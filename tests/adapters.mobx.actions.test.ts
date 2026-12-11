import { createRequire } from 'node:module';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  action,
  autorun,
  configure,
  flow,
  makeAutoObservable,
  makeObservable,
  observable,
  reaction,
  runInAction,
  transaction,
} from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

class CartStore {
  items: string[] = [];
  total = 0;

  constructor() {
    makeAutoObservable(this);
  }

  addItem(item: string, price: number) {
    this.items.push(item);
    this.total += price;
  }

  addMany(entries: Array<[string, number]>) {
    entries.forEach(([item, price]) => this.addItem(item, price));
  }

  takeFrom(other: { items: string[] }) {
    this.items.push(...other.items);
  }

  *load(fetchItems: () => Promise<string[]>) {
    const items: string[] = yield fetchItems();
    this.items = items;
  }
}

/** An object of a class of the app's own, which MobX does not observe. */
class Basket {
  items = ['cake'];
}

// (In brackets: the published build shortens a property named `version`, and so does the
// run of the tests with the build's short names)
const [mobxMajor, mobxMinor] = (
  createRequire(import.meta.url)('mobx/package.json') as Record<string, string>
)['version']
  .split('.')
  .map(Number);

/** MobX names a method of `observable({ ... })` with the object's name from 6.2.0 on. */
const namesMethodsWithTheirObject = mobxMajor > 6 || mobxMinor >= 2;

/** What every test connected, ended in `afterEach`. */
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

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  configure({
    enforceActions: 'observed',
    observableRequiresReaction: false,
    reactionRequiresObservable: false,
    computedRequiresReaction: false,
  });
});

describe('reportMobxObservable and the actions of MobX', () => {
  it('reports the writes of an action once, as the action ends, with its name and arguments', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, 'Cart');
    cart.addItem('tea', 4);
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addItem', args: ['tea', 4] }, value: { items: ['tea'], total: 4 } },
    ]);
  });

  it('names the outermost action when actions call each other', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, 'Cart');
    cart.addMany([
      ['tea', 4],
      ['cake', 6],
    ]);
    await untilSent();

    expect(sentActions(requests)).toEqual([
      undefined,
      {
        type: 'addMany',
        args: [
          [
            ['tea', 4],
            ['cake', 6],
          ],
        ],
      },
    ]);
  });

  it('names an action made with `action(name, ...)` by that name', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = observable({ count: 0 });
    const increment = action('increment', () => {
      counter.count += 1;
    });
    connect(counter, 'Counter');
    increment();
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'increment' }]);
  });

  it('names the action of `makeObservable` by its property', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = makeObservable(
      {
        count: 0,
        reset() {
          this.count = 0;
        },
      },
      { count: observable, reset: action },
    );
    runInAction(() => {
      counter.count = 3;
    });
    connect(counter, 'Counter');
    counter.reset();
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'reset' }]);
  });

  it('names a method of `observable({ ... })` as MobX does: with the object’s name, from 6.2.0', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const coupon = observable({
      code: '',
      setCode(code: string) {
        this.code = code;
      },
    });
    const form = observable(
      {
        code: '',
        setCode(code: string) {
          this.code = code;
        },
      },
      undefined,
      { name: 'Form' },
    );
    connect(coupon, 'Coupon');
    connect(form, 'Form');
    coupon.setCode('ORBIT10');
    form.setCode('ORBIT20');
    await untilSent();

    expect(sentActions(requests)).toEqual(
      namesMethodsWithTheirObject
        ? [
            undefined,
            undefined,
            { type: expect.stringMatching(/^ObservableObject@\d+\.setCode$/), args: ['ORBIT10'] },
            { type: 'Form.setCode', args: ['ORBIT20'] },
          ]
        : [
            undefined,
            undefined,
            { type: 'setCode', args: ['ORBIT10'] },
            { type: 'setCode', args: ['ORBIT20'] },
          ],
    );
  });

  it('names `runInAction` as MobX does: by the function given, or "<unnamed action>"', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ total: 0 });
    connect(cart, 'Cart');
    runInAction(() => {
      cart.total = 1;
    });
    runInAction(function applyDiscount() {
      cart.total = 0.5;
    });
    await untilSent();

    expect(sentActions(requests)).toEqual([
      undefined,
      { type: '<unnamed action>' },
      { type: 'applyDiscount' },
    ]);
  });

  it('reports the writes of a transaction once, with no action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ items: 0, total: 0 });
    connect(cart, 'Cart');
    transaction(() => {
      cart.items = 1;
      cart.total = 4;
    });
    await untilSent();

    const changes = sentEvents(requests).slice(1);
    expect(changes.map((event) => event.value)).toEqual([{ items: 1, total: 4 }]);
    expect(changes[0]).not.toHaveProperty('action');
  });

  it('reports a write outside any action, where MobX allows one, with no action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = observable({ total: 0 });
    connect(cart, 'Cart');
    cart.total = 4;
    await untilSent();

    const changes = sentEvents(requests).slice(1);
    expect(changes.map((event) => event.value)).toEqual([{ total: 4 }]);
    expect(changes[0]).not.toHaveProperty('action');
  });

  it('reports each step of a flow that writes, named by the flow, with its run and step', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, 'Cart');
    await cart.load(async () => ['tea']);
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      {
        action: { type: 'load', flow: { run: expect.any(Number), step: 1 } },
        value: { items: ['tea'], total: 0 },
      },
    ]);
  });

  it('copies an observable argument, and leaves out arguments that are not plain data', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, 'Cart');
    cart.takeFrom(observable({ items: ['tea'] }));
    cart.takeFrom(new Basket());
    await untilSent();

    expect(sentActions(requests)).toEqual([
      undefined,
      { type: 'takeFrom', args: [{ items: ['tea'] }] },
      { type: 'takeFrom' },
    ]);
  });

  it('names the action while a computed value the app watches changes with it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({
      items: [] as string[],
      get count() {
        return this.items.length;
      },
    });
    const seenCounts: number[] = [];
    stops.push(autorun(() => seenCounts.push(cart.count)));
    connect(cart, 'Cart');
    const addTea = action('addTea', () => cart.items.push('tea'));
    addTea();
    await untilSent();

    expect(seenCounts).toEqual([0, 1]);
    expect(sentActions(requests)).toEqual([undefined, { type: 'addTea' }]);
  });

  it('names the action that set off a reaction of the app, for what that reaction wrote', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0, label: 'empty' });
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
      ),
    );
    connect(cart, 'Cart');
    const addOne = action('addOne', () => {
      cart.items += 1;
    });
    addOne();
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addOne' }, value: { items: 1, label: '1 items' } },
    ]);
  });

  it('reports a write of an observable that two reported stores share, in both, with its action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const owner = observable({ name: 'Ada' });
    connect(observable({ owner }), 'Cart');
    connect(observable({ owner }), 'Wishlist');
    const rename = action('rename', (name: string) => {
      owner.name = name;
    });
    rename('Grace');
    await untilSent();

    expect(sentEvents(requests).slice(2)).toMatchObject([
      { identify: 'Cart', action: { type: 'rename', args: ['Grace'] } },
      { identify: 'Wishlist', action: { type: 'rename', args: ['Grace'] } },
    ]);
  });

  it('starts reporting actions again when connected inside a running action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    runInAction(() => {
      connect(cart, 'Cart');
      cart.addItem('tea', 4);
    });
    cart.addItem('cake', 6);
    await untilSent();

    expect(sentActions(requests)).toEqual([
      undefined,
      undefined,
      { type: 'addItem', args: ['cake', 6] },
    ]);
  });
});

describe('reportMobxObservable and the rules MobX enforces', () => {
  it('never writes, nor reads outside a reaction, so MobX’s strictest settings say nothing', async () => {
    const warn = vi.spyOn(console, 'warn');
    captureRequests();
    rocketStateMcp.enable();
    // (Made before the settings: MobX 6.0 itself reads the new object outside a reaction
    // as it makes it observable, and warns of that)
    const otherCart = observable({ items: ['tea'] });
    configure({
      enforceActions: 'always',
      observableRequiresReaction: true,
      reactionRequiresObservable: true,
      computedRequiresReaction: true,
    });
    const cart = new CartStore();
    connect(cart, 'Cart');
    cart.takeFrom(otherCart);
    await untilSent();

    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves MobX’s own warning for a write outside an action as it is', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    configure({ enforceActions: 'always' });
    const cart = observable({ total: 0 });
    connect(cart, 'Cart');
    cart.total = 4;

    expect(warn).toHaveBeenCalledTimes(1);
    expect(cart.total).toBe(4);
  });

  it('lets an error of an action reach its caller, and reports what the action wrote before it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ total: 0 });
    connect(cart, 'Cart');
    const failToPay = action('failToPay', () => {
      cart.total = 1;
      throw new Error('Declined');
    });

    expect(failToPay).toThrow('Declined');
    await untilSent();
    expect(sentEvents(requests).slice(1)).toMatchObject([{ action: { type: 'failToPay' } }]);
  });

  it('leaves the observable and the app’s reactions working as before while no session is on', () => {
    const requests = captureRequests();
    const cart = new CartStore();
    const seenTotals: number[] = [];
    stops.push(autorun(() => seenTotals.push(cart.total)));
    connect(cart, 'Cart');
    cart.addItem('tea', 4);

    expect(seenTotals).toEqual([0, 4]);
    expect(cart.items).toEqual(['tea']);
    expect(requests).toHaveLength(0);
  });

  it('tells the server the label ended when the function it returned is called, and reports a store connected under it after', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstCart = new CartStore();
    const stopFirst = connect(firstCart, 'Cart');
    stopFirst();
    stopFirst();
    firstCart.addItem('tea', 4);
    const secondCart = new CartStore();
    connect(secondCart, 'Cart');
    secondCart.addItem('cake', 6);
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended', 'Cart', 'Cart']);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], total: 0 },
      undefined,
      { items: [], total: 0 },
      { items: ['cake'], total: 6 },
    ]);
  });

  it('lets the one of two stores under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstCart = new CartStore();
    const secondCart = new CartStore();
    const stopFirst = connect(firstCart, 'Cart');
    connect(secondCart, 'Cart');
    firstCart.addItem('tea', 4);
    secondCart.addItem('cake', 6);
    stopFirst();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart', 'Cart', 'Cart']);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], total: 0 },
      { items: [], total: 0 },
      { items: ['tea'], total: 4 },
      { items: ['cake'], total: 6 },
    ]);
  });
});
