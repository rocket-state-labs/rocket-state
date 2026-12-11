import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  _getGlobalState,
  action,
  configure,
  flow,
  observable,
  observe,
  runInAction,
  spy,
  transaction,
} from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected or started, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(observableToReport: object, identify: string) {
  const stop = reportMobxObservable(observableToReport, { identify });
  stops.push(stop);
  return stop;
}

/** The action of every event the requests carried, in the order they were reported. */
function sentActions(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => event.action);
}

/** Makes every write of `cart.items` throw in a listener of the app's, as a bug of the app would. */
function throwOnEveryWrite(cart: { items: number }) {
  stops.push(
    observe(cart, 'items', () => {
      throw new Error('listener of the app');
    }),
  );
}

/** How many listeners MobX's spy has (MobX keeps them on its global state). */
const spyListeners = () => _getGlobalState().spyListeners.length;

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  configure({ enforceActions: 'observed' });
});

describe('reportMobxObservable names the right action, whatever throws', () => {
  it('names the action whose write a listener of `observe` threw in', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    throwOnEveryWrite(cart);
    const addItem = action('addItem', () => {
      cart.items += 1;
    });

    expect(addItem).toThrow('listener of the app');
    await untilSent();
    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addItem' }, value: { items: 1 } },
    ]);
  });

  it('names no action for a later write outside any action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    const stopObserving = observe(cart, 'items', () => {
      throw new Error('listener of the app');
    });
    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    expect(addItem).toThrow('listener of the app');
    stopObserving();
    cart.items = 5;
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'addItem' }, undefined]);
  });

  it('names no action for the later writes of a transaction', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ items: 0, total: 0 });
    connect(cart, 'Cart');
    const stopObserving = observe(cart, 'items', () => {
      throw new Error('listener of the app');
    });
    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    expect(addItem).toThrow('listener of the app');
    stopObserving();
    transaction(() => {
      cart.total = 4;
    });
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'addItem' }, undefined]);
  });

  it('names no action once an action that caught such an error has ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ items: 0, total: 0 });
    connect(cart, 'Cart');
    throwOnEveryWrite(cart);
    const checkout = action('checkout', () => {
      try {
        cart.items += 1;
      } catch {
        cart.total = 4;
      }
    });
    checkout();
    cart.total = 0;
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'checkout' }, undefined]);
  });

  it('names the outer action when a nested one threw and the outer one caught it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0, total: 0 });
    connect(cart, 'Cart');
    const failToAdd = action('failToAdd', () => {
      cart.items += 1;
      throw new Error('Out of stock');
    });
    const checkout = action('checkout', () => {
      try {
        failToAdd();
      } catch {
        cart.total = 4;
      }
    });
    checkout();
    runInAction(function applyDiscount() {
      cart.total = 3;
    });
    await untilSent();

    expect(sentActions(requests)).toEqual([
      undefined,
      { type: 'checkout' },
      { type: 'applyDiscount' },
    ]);
  });

  it('names no action for a later write after an action threw', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ total: 0 });
    connect(cart, 'Cart');
    const failToPay = action('failToPay', () => {
      cart.total = 1;
      throw new Error('Declined');
    });
    expect(failToPay).toThrow('Declined');
    cart.total = 2;
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'failToPay' }, undefined]);
  });

  it('names the cancel step of a cancelled flow for what it writes, and no action after it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ status: 'idle' });
    connect(cart, 'Cart');
    const loadCart = flow(function* load() {
      try {
        yield new Promise(() => {});
      } finally {
        cart.status = 'cancelled';
      }
    });
    const loading = loadCart();
    loading.cancel();
    await loading.catch(() => {});
    cart.status = 'idle';
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      {
        action: { type: 'load', flow: { run: expect.any(Number), step: 'cancel' } },
        value: { status: 'cancelled' },
      },
      { value: { status: 'idle' } },
    ]);
    expect(sentEvents(requests)[2]).not.toHaveProperty('action');
  });

  it('names no action for what an action running as the session started changes', async () => {
    const requests = captureRequests();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    runInAction(function restore() {
      rocketStateMcp.enable();
      addItem();
    });
    addItem();
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, undefined, { type: 'addItem' }]);
  });

  it('keeps in step when the app listens to the spy too, as an action that ran before ends', async () => {
    const requests = captureRequests();
    stops.push(spy(() => {}));
    configure({ enforceActions: 'never' });
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    runInAction(function restore() {
      rocketStateMcp.enable();
      addItem();
    });
    addItem();
    cart.items = 0;
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, undefined, { type: 'addItem' }, undefined]);
  });
});

describe('reportMobxObservable listens to MobX’s spy only while it watches for a session', () => {
  it('does not listen while no session is on', () => {
    const listenersBefore = spyListeners();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    connect(observable({ name: 'Ada' }), 'User');
    runInAction(() => {
      cart.items = 1;
    });

    expect(spyListeners()).toBe(listenersBefore);
  });

  it('listens once while observables are watched, and stops when the last one ends', () => {
    captureRequests();
    rocketStateMcp.enable();
    const listenersBefore = spyListeners();
    const stopCart = connect(observable({ items: 0 }), 'Cart');
    const stopUser = connect(observable({ name: 'Ada' }), 'User');
    expect(spyListeners()).toBe(listenersBefore + 1);

    stopCart();
    stopCart();
    expect(spyListeners()).toBe(listenersBefore + 1);
    stopUser();
    expect(spyListeners()).toBe(listenersBefore);
  });

  it('starts listening as a session starts after the observable was connected', async () => {
    const requests = captureRequests();
    const listenersBefore = spyListeners();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    rocketStateMcp.enable();
    expect(spyListeners()).toBe(listenersBefore + 1);

    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    addItem();
    await untilSent();
    expect(sentActions(requests)).toEqual([undefined, { type: 'addItem' }]);
  });

  it('stops at the first change of each observable after the session ended', () => {
    captureRequests();
    rocketStateMcp.enable();
    const listenersBefore = spyListeners();
    const cart = observable({ items: 0 });
    const user = observable({ name: 'Ada' });
    connect(cart, 'Cart');
    connect(user, 'User');
    rocketStateMcp.disable();

    runInAction(() => {
      cart.items = 1;
    });
    expect(spyListeners()).toBe(listenersBefore + 1);
    runInAction(() => {
      user.name = 'Grace';
    });
    expect(spyListeners()).toBe(listenersBefore);
  });

  it('listens again, and names actions, when the next session asks what the observable holds', async () => {
    const requests = captureRequests();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    const addItem = action('addItem', () => {
      cart.items += 1;
    });
    rocketStateMcp.enable();
    await untilSent();
    rocketStateMcp.disable();
    addItem();
    rocketStateMcp.enable();
    addItem();
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [{ items: 0 }, undefined],
      [{ items: 1 }, undefined],
      [{ items: 2 }, { type: 'addItem' }],
    ]);
  });

  it('names the action for an observable that shares a nested one with an observable that ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const owner = observable({ name: 'Ada' });
    const stopCart = connect(observable({ owner }), 'Cart');
    connect(observable({ owner }), 'Wishlist');
    stopCart();
    const rename = action('rename', (name: string) => {
      owner.name = name;
    });
    rename('Grace');
    await untilSent();

    expect(sentEvents(requests).slice(2)).toMatchObject([
      { identify: 'Cart', ended: true },
      { identify: 'Wishlist', action: { type: 'rename', args: ['Grace'] } },
    ]);
  });

  it('keeps nothing of an action that was running as the last observable ended', async () => {
    setFlagsFromString('--expose-gc');
    const collectGarbage = runInNewContext('gc') as () => void;
    captureRequests();
    rocketStateMcp.enable();
    const stopCart = connect(observable({ items: 0 }), 'Cart');
    /** Runs an action, given an object of the app's, that ends the report. */
    function endReportInsideAction() {
      const order = { lines: ['tea'] };
      action('checkout', (_order: object) => stopCart())(order);
      return new WeakRef(order);
    }
    const order = endReportInsideAction();

    for (let attempt = 0; attempt < 10 && order.deref() !== undefined; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      collectGarbage();
    }
    expect(order.deref() === undefined).toBe(true);
  });
});
