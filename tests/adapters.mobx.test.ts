import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import {
  configure,
  makeAutoObservable,
  onBecomeObserved,
  observable,
  ObservableMap,
  ObservableSet,
  runInAction,
  type IObservableArray,
  type IObservableValue,
} from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { rocketStateReduxDevTools } from '../src/devtools';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

class CartStore {
  items: string[] = [];
  owner = { name: 'Ada' };
  #discountCode = 'SPRING';

  constructor() {
    makeAutoObservable(this);
  }

  get count() {
    return this.items.length;
  }

  get discountCode() {
    return this.#discountCode;
  }

  addItem(item: string) {
    this.items.push(item);
  }
}

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(observableToReport: object, identify: string) {
  stops.push(reportMobxObservable(observableToReport, { identify }));
}

/** The value of every event the requests carried, in the order they were reported. */
function sentValues(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => event.value);
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  configure({ enforceActions: 'observed' });
});

describe('reportMobxObservable', () => {
  it('reports what an observable object holds as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(observable({ items: ['tea'], total: 4 }), 'Cart');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['mobx/Cart']);
    expect(requests[0].batch.state).toEqual({ Cart: { items: ['tea'], total: 4 } });
  });

  it('reports every change of an observable array', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const queue: IObservableArray<number> = observable([1]);
    connect(queue, 'Queue');
    runInAction(() => queue.push(2));
    runInAction(() => queue.splice(0, 1));
    await untilSent();

    expect(sentValues(requests)).toEqual([[1], [1, 2], [2]]);
  });

  it('reports an observable Map as a Map, and every change of it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const prices = new ObservableMap<string, number>([['tea', 4]]);
    connect(prices, 'Prices');
    runInAction(() => prices.set('cake', 6));
    runInAction(() => prices.delete('tea'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { __type: 'Map', value: [['tea', 4]] },
      {
        __type: 'Map',
        value: [
          ['tea', 4],
          ['cake', 6],
        ],
      },
      { __type: 'Map', value: [['cake', 6]] },
    ]);
  });

  it('reports an observable Set as a Set, and every change of it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const tags = new ObservableSet<string>(['new']);
    connect(tags, 'Tags');
    runInAction(() => tags.add('sale'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { __type: 'Set', value: ['new'] },
      { __type: 'Set', value: ['new', 'sale'] },
    ]);
  });

  it('reports the value of a box', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const count: IObservableValue<number> = observable.box(1);
    connect(count, 'Count');
    runInAction(() => count.set(2));
    await untilSent();

    expect(sentValues(requests)).toEqual([1, 2]);
  });

  it('reports the data of a class store, without its computed values, methods or private fields', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, 'Cart');
    cart.addItem('tea');
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { items: [], owner: { name: 'Ada' } },
      { items: ['tea'], owner: { name: 'Ada' } },
    ]);
  });

  it('reports a change deep inside nested observables', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop = observable({ cart: { lines: [{ id: 7, qty: 1 }] } });
    connect(shop, 'Shop');
    runInAction(() => {
      shop.cart.lines[0].qty = 2;
    });
    await untilSent();

    expect(sentValues(requests)[1]).toEqual({ cart: { lines: [{ id: 7, qty: 2 }] } });
  });

  it('writes what JSON cannot hold with the tags of the wire', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const order: Record<string, unknown> = observable({
      placedAt: new Date(0),
      note: undefined,
      lines: new Map([['tea', 1]]),
    });
    runInAction(() => {
      order.self = order;
    });
    connect(order, 'Order');
    await untilSent();

    expect(sentValues(requests)[0]).toEqual({
      placedAt: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
      lines: { __type: 'Map', value: [['tea', 1]] },
      self: { __type: 'Circular' },
    });
  });

  it('reports each of two observables under its own label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0 });
    const user = observable({ name: 'Ada' });
    connect(cart, 'Cart');
    connect(user, 'User');
    runInAction(() => {
      user.name = 'Grace';
    });
    await untilSent();

    expect(eventTypes(requests)).toEqual(['mobx/Cart', 'mobx/User', 'mobx/User']);
    expect(requests[requests.length - 1].batch.state).toEqual({
      Cart: { items: 0 },
      User: { name: 'Grace' },
    });
  });

  it('reports what the observable holds when a session starts after it was connected', async () => {
    const requests = captureRequests();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    runInAction(() => {
      cart.items = 1;
    });
    rocketStateMcp.enable();
    await untilSent();

    expect(sentValues(requests)).toEqual([{ items: 1 }]);
  });

  it('reports to a session the bridge starts after the observable was connected', async () => {
    const requests = captureRequests();
    const cart = observable({ items: [] as string[] });
    connect(cart, 'Cart');
    rocketStateReduxDevTools.enable({ mcp: {} });
    runInAction(() => {
      cart.items.push('tea');
    });
    await untilSent();
    rocketStateReduxDevTools.disable();

    expect(sentValues(requests)).toEqual([{ items: [] }, { items: ['tea'] }]);
  });

  it('reports to the next session after it changed while none was on', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const cart = observable({ items: [] as string[] });
    connect(cart, 'Cart');
    await untilSent();
    rocketStateReduxDevTools.disable();
    runInAction(() => {
      cart.items.push('while off');
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    runInAction(() => {
      cart.items.push('tea');
    });
    await untilSent();
    rocketStateReduxDevTools.disable();

    expect(sentValues(requests)).toEqual([
      { items: [] },
      { items: ['while off'] },
      { items: ['while off', 'tea'] },
    ]);
  });

  it('does not watch the observable while no session is on', () => {
    captureRequests();
    const cart = observable({ items: 0 });
    const watched = vi.fn();
    stops.push(onBecomeObserved(cart, 'items', watched));
    connect(cart, 'Cart');
    runInAction(() => {
      cart.items = 1;
    });

    expect(watched).not.toHaveBeenCalled();
    rocketStateMcp.enable();
    expect(watched).toHaveBeenCalledTimes(1);
  });

  it('reads nothing of the observable once the session has ended, and reports again to the next', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0 });
    // (A field MobX does not observe: its getter runs once per copy of the observable)
    let copiesMade = 0;
    Object.defineProperty(cart, 'copies', {
      enumerable: true,
      get: () => {
        copiesMade += 1;
        return 0;
      },
    });
    connect(cart, 'Cart');
    await untilSent();
    rocketStateMcp.disable();
    runInAction(() => {
      cart.items = 1;
    });
    runInAction(() => {
      cart.items = 2;
    });

    expect(copiesMade).toBe(1);
    rocketStateMcp.enable();
    runInAction(() => {
      cart.items = 3;
    });
    await untilSent();
    expect(sentValues(requests)).toEqual([
      { items: 0, copies: 0 },
      { items: 2, copies: 0 },
      { items: 3, copies: 0 },
    ]);
  });

  it('skips a report while the observable cannot be read, and reports again once it can', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const settings = observable({ isBroken: false });
    // (A field MobX does not observe, whose getter fails as the copy reads it)
    Object.defineProperty(settings, 'mode', {
      enumerable: true,
      get: () => {
        if (settings.isBroken) {
          throw new Error('Broken');
        }
        return 'dark';
      },
    });
    connect(settings, 'Settings');
    runInAction(() => {
      settings.isBroken = true;
    });
    runInAction(() => {
      settings.isBroken = false;
    });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { isBroken: false, mode: 'dark' },
      { isBroken: false, mode: 'dark' },
    ]);
  });

  it('accepts every kind of observable, and refuses what is not an object', () => {
    expectTypeOf(reportMobxObservable).toBeCallableWith(new CartStore(), { identify: 'Cart' });
    expectTypeOf(reportMobxObservable).toBeCallableWith(new ObservableMap(), { identify: 'M' });
    expectTypeOf(reportMobxObservable).toBeCallableWith(observable.box(1), { identify: 'B' });
    expectTypeOf(reportMobxObservable).toBeCallableWith(observable([1]), { identify: 'A' });
    expectTypeOf<number>().not.toMatchTypeOf<Parameters<typeof reportMobxObservable>[0]>();
    expectTypeOf<{ label: string }>().not.toMatchTypeOf<
      Parameters<typeof reportMobxObservable>[1]
    >();
  });
});
