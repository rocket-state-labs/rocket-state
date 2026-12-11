import ts from 'typescript';
import { describe, it, expect, afterEach } from 'vitest';
import * as mobx from 'mobx';
import {
  action,
  computed,
  configure,
  makeAutoObservable,
  makeObservable,
  observable,
  ObservableMap,
  onBecomeObserved,
  runInAction,
} from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable, type ReportMobxObservableOptions } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

class CartStore {
  items: string[] = [];
  #timesCountComputed = 0;

  constructor() {
    makeAutoObservable(this);
  }

  get count() {
    this.#timesCountComputed += 1;
    return this.items.length;
  }

  /** How often MobX computed `count`. */
  timesCountComputed() {
    return this.#timesCountComputed;
  }

  get isEmpty() {
    return this.items.length === 0;
  }

  addItem(item: string) {
    this.items.push(item);
  }
}

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(observableToReport: object, options: ReportMobxObservableOptions) {
  stops.push(reportMobxObservable(observableToReport, options));
}

/** The value of every event the requests carried, in the order they were reported. */
function sentValues(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => event.value);
}

/**
 * Makes a store whose class is decorated, compiled by TypeScript as an app's build would
 * compile it (this suite's own transform compiles no decorators).
 */
function makeDecoratedStore(source: string, experimentalDecorators: boolean): object {
  const { outputText } = ts.transpileModule(`function makeStore(mobx) { ${source} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, experimentalDecorators },
  });
  const makeStore = new Function(`${outputText}; return makeStore;`)() as (
    library: typeof mobx,
  ) => object;
  return makeStore(mobx);
}

/** A store of 2022.3 decorators, whose `@computed` getter stays on its class's prototype. */
const makeDecoratedCart = () =>
  makeDecoratedStore(
    `const { observable, computed } = mobx;
    class DecoratedCart {
      @observable accessor items = [];
      @computed get count() { return this.items.length; }
    }
    return new DecoratedCart();`,
    false,
  ) as { items: string[] };

/** A store of TypeScript's `experimentalDecorators`, which MobX 6 reads in `makeObservable`. */
const makeLegacyDecoratedCart = () =>
  makeDecoratedStore(
    `const { observable, computed, makeObservable } = mobx;
    class LegacyCart {
      @observable items = [];
      constructor() { makeObservable(this); }
      @computed get count() { return this.items.length; }
    }
    return new LegacyCart();`,
    true,
  );

/** `true` where MobX can make the store: from 6.11.0 for one, in MobX 6 alone for the other. */
function canMake(makeStore: () => object) {
  try {
    makeStore();
    return true;
  } catch {
    return false;
  }
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  configure({ enforceActions: 'observed' });
});

describe('reportMobxObservable with `computeds`', () => {
  it('reports every computed value beside the data with `computeds: true`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, { identify: 'Cart', computeds: true });
    cart.addItem('tea');
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { items: [], count: 0, isEmpty: true },
      { items: ['tea'], count: 1, isEmpty: false },
    ]);
  });

  it('reports only the computed values it is given the names of', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(new CartStore(), { identify: 'Cart', computeds: ['isEmpty'] });
    await untilSent();

    expect(sentValues(requests)).toEqual([{ items: [], isEmpty: true }]);
  });

  it('does not read a listed name that is not a computed value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let labelsRead = 0;
    class PricedCart {
      items = ['tea'];

      constructor() {
        makeObservable(this, { items: observable, total: computed, clear: action });
      }

      get total() {
        return this.items.length * 4;
      }

      /** A getter MobX does not observe. */
      get label() {
        labelsRead += 1;
        return 'cart';
      }

      clear() {
        this.items = [];
      }
    }
    connect(new PricedCart(), {
      identify: 'Cart',
      computeds: ['total', 'label', 'clear', 'items', 'missing'],
    });
    await untilSent();

    expect(sentValues(requests)).toEqual([{ items: ['tea'], total: 4 }]);
    expect(labelsRead).toBe(0);
  });

  it('finds the computed values declared with `makeObservable` and with `observable()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const annotated = makeObservable(
      {
        price: 4,
        get withTax() {
          return this.price * 2;
        },
      },
      { price: observable, withTax: computed },
    );
    const literal = observable({
      price: 4,
      get withTax() {
        return this.price * 3;
      },
    });
    connect(annotated, { identify: 'Annotated', computeds: true });
    connect(literal, { identify: 'Literal', computeds: true });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { price: 4, withTax: 8 },
      { price: 4, withTax: 12 },
    ]);
  });

  it.skipIf(!canMake(makeDecoratedCart))(
    'finds a computed value declared with `@computed`, which its class’s prototype holds',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const cart = makeDecoratedCart();
      connect(cart, { identify: 'Cart', computeds: true });
      runInAction(() => {
        cart.items = ['tea'];
      });
      await untilSent();

      expect(sentValues(requests).map((value) => (value as { count: number }).count)).toEqual([
        0, 1,
      ]);
    },
  );

  it.skipIf(!canMake(makeLegacyDecoratedCart))(
    'finds a computed value declared with a decorator of TypeScript’s `experimentalDecorators`',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      connect(makeLegacyDecoratedCart(), { identify: 'Cart', computeds: true });
      await untilSent();

      expect(sentValues(requests)).toEqual([{ items: [], count: 0 }]);
    },
  );

  it('ignores `computeds` for an observable that is not an object', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(observable([1]), { identify: 'Queue', computeds: true });
    connect(new ObservableMap([['tea', 4]]), { identify: 'Prices', computeds: ['size'] });
    await untilSent();

    expect(sentValues(requests)).toEqual([[1], { __type: 'Map', value: [['tea', 4]] }]);
  });
});

describe('reportMobxObservable with `computeds`, and what a computed value holds', () => {
  it('writes a computed value that throws as its error, and the rest of the store as usual', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({
      stock: 0,
      get firstUnit() {
        if (this.stock === 0) {
          throw new Error('Out of stock');
        }
        return 1;
      },
      get isEmpty() {
        return this.stock === 0;
      },
    });
    connect(cart, { identify: 'Cart', computeds: true });
    runInAction(() => {
      cart.stock = 2;
    });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { stock: 0, firstUnit: { __type: 'Error', value: 'Error: Out of stock' }, isEmpty: true },
      { stock: 2, firstUnit: 1, isEmpty: false },
    ]);
  });

  it('writes what a computed value throws that is not an error as an error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({
      get total(): number {
        throw 'No prices yet';
      },
    });
    connect(cart, { identify: 'Cart', computeds: true });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { total: { __type: 'Error', value: 'Error: No prices yet' } },
    ]);
  });

  it('copies the observables in a plain array a computed value returns, and hears them change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    // (Outside the store: only the computed value reads them)
    const catalog = observable([
      { name: 'tea', price: 4, isFeatured: true },
      { name: 'cake', price: 6, isFeatured: false },
    ]);
    const shop = observable({
      get featured() {
        return catalog.filter((product) => product.isFeatured);
      },
    });
    connect(shop, { identify: 'Shop', computeds: true });
    runInAction(() => {
      catalog[0].price = 5;
    });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { featured: [{ name: 'tea', price: 4, isFeatured: true }] },
      { featured: [{ name: 'tea', price: 5, isFeatured: true }] },
    ]);
  });

  it('copies a plain object a computed value returns, with what JSON cannot hold tagged', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const order = observable({
      placedAt: 0,
      get summary() {
        const summary: Record<string, unknown> = { placedAt: new Date(this.placedAt) };
        summary.self = summary;
        summary.lines = [summary.placedAt, summary.placedAt];
        return summary;
      },
    });
    connect(order, { identify: 'Order', computeds: ['summary'] });
    await untilSent();

    const date = { __type: 'Date', value: '1970-01-01T00:00:00.000Z' };
    expect(sentValues(requests)).toEqual([
      {
        placedAt: 0,
        summary: { placedAt: date, self: { __type: 'Circular' }, lines: [date, date] },
      },
    ]);
  });

  it('reports a computed value that changes with an observable outside the store, with the action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const taxRate = observable.box(0.1);
    const cart = observable({
      subtotal: 10,
      get total() {
        return this.subtotal * (1 + taxRate.get());
      },
    });
    connect(cart, { identify: 'Cart', computeds: true });
    action('raiseTax', () => taxRate.set(0.5))();
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'raiseTax' }, value: { subtotal: 10, total: 15 } },
    ]);
  });
});

describe('reportMobxObservable with `computeds`, and what it costs', () => {
  it('does not read a computed value while no session is on', () => {
    captureRequests();
    const cart = new CartStore();
    let observedCount = 0;
    stops.push(onBecomeObserved(cart, 'count', () => (observedCount += 1)));
    connect(cart, { identify: 'Cart', computeds: true });
    cart.addItem('tea');

    expect(cart.timesCountComputed()).toBe(0);
    expect(observedCount).toBe(0);
    rocketStateMcp.enable();
    expect(observedCount).toBe(1);
  });

  it('computes a reported value again after every change while a session is on, read or not', () => {
    captureRequests();
    rocketStateMcp.enable();
    const cart = new CartStore();
    connect(cart, { identify: 'Cart', computeds: ['count'] });
    cart.addItem('tea');
    cart.addItem('cake');

    expect(cart.timesCountComputed()).toBe(3);
  });
});
