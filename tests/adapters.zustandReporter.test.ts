import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { zustandReporter } from '../src/adapters/zustand';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import {
  createMiddlewareStore,
  createTestStore,
  isZustandAtLeast,
  type NamedSet,
  type ZustandMiddleware,
} from './adapters.zustandStores';

/**
 * The middleware, on its own and as an app writes it. Its place among Zustand's own
 * middlewares is tested in `adapters.zustandMiddlewares.test.ts`, and the hydrations of
 * `persist` in `adapters.zustandPersist.test.ts`.
 */

interface CartState {
  items: string[];
  add: (item: string) => void;
}

const reporters: Array<{ stopReporting(): void }> = [];

/** A cart whose `add` names its write as the app passes it: a name, an object, or nothing. */
function createCart(name?: unknown) {
  const reporter = zustandReporter({ identify: 'Cart' });
  reporters.push(reporter);
  const store = createMiddlewareStore<CartState>(
    reporter((set: NamedSet<CartState>) => ({
      items: [],
      add: (item: string) => set((cart) => ({ items: [...cart.items, item] }), false, name),
    })),
  );
  return { store, reporter };
}

/** Every report as `[action, origin, items]`. */
function sentReports(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map((event) => [
    event.action,
    event.origin,
    (event.value as { items: string[] }).items,
  ]);
}

/** Zustand hands a middleware the store from 0.2.1 on. */
const middlewareGetsStore = (() => {
  let storeHandedOver = false;
  createTestStore((...creatorArguments: unknown[]) => {
    storeHandedOver = creatorArguments[2] !== undefined;
    return {};
  });
  return storeHandedOver;
})();

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.skipIf(!middlewareGetsStore)('zustandReporter', () => {
  it('reports the state the store is created with, its functions by their names', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createCart('cart/add');
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], add: { __type: 'Function', value: 'add' } },
    ]);
  });

  it('reports a change with the name its write was given, as the action `{ type }`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart('cart/add');
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
    ]);
  });

  it('reports an action object as it was given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart({ type: 'cart/add', source: 'button' });
    store.getState().add('tea');
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({ type: 'cart/add', source: 'button' });
  });

  it('reports a write given no name with no action, guessing none', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart();
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, undefined, ['tea']],
    ]);
  });

  it('reports a `store.setState()` from outside the store with its name', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart();
    store.setState({ items: ['cake'] }, false, 'cart/filled');
    await untilSent();

    expect(sentReports(requests)[1]).toEqual([{ type: 'cart/filled' }, undefined, ['cake']]);
  });

  it('passes every write on as it was given, and returns what the store returned', () => {
    const writesSeen: unknown[][] = [];
    // A middleware outside the reporter, as `devtools` is: it sees what the reporter passes on
    const watchWrites: ZustandMiddleware =
      (initializer) =>
      (set: (...writeArguments: unknown[]) => unknown, ...rest: unknown[]) =>
        (initializer as (...creatorArguments: unknown[]) => unknown)(
          (...writeArguments: unknown[]) => {
            writesSeen.push(writeArguments);
            set(...writeArguments);
            return 'written';
          },
          ...rest,
        );
    const reporter = zustandReporter({ identify: 'Cart' });
    reporters.push(reporter);
    let returned: unknown;
    const store = createMiddlewareStore<CartState>(
      watchWrites(
        reporter((set: (...writeArguments: unknown[]) => unknown) => ({
          items: [],
          add: (item: string) => {
            returned = set({ items: [item] }, false, 'cart/add', 'more');
          },
        })),
      ),
    );
    store.getState().add('tea');

    expect(writesSeen).toEqual([[{ items: ['tea'] }, false, 'cart/add', 'more']]);
    expect(returned).toBe('written');
  });

  it('reports a write a listener of the app makes as it hears of another after it, with its own action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart('cart/add');
    store.subscribe(() => {
      if (store.getState().items.length === 1) {
        store.setState({ items: ['tea', 'cake'] }, false, 'cart/suggested');
      }
    });
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [{ type: 'cart/suggested' }, undefined, ['tea', 'cake']],
    ]);
  });

  it('reports the next change without the action of a write whose listener threw', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store } = createCart('cart/add');
    const unsubscribe = store.subscribe(() => {
      throw new Error('listener failed');
    });
    expect(() => store.getState().add('tea')).toThrow('listener failed');
    unsubscribe();
    store.setState({ items: [] });
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [undefined, undefined, []],
    ]);
  });

  it('leaves the store working as before while no session is on', () => {
    const requests = captureRequests();
    const { store } = createCart('cart/add');
    store.getState().add('tea');

    expect(store.getState().items).toEqual(['tea']);
    expect(requests).toHaveLength(0);
  });

  it('reports to a session that starts later what the store holds then', async () => {
    const requests = captureRequests();
    const { store } = createCart('cart/add');
    store.getState().add('tea');
    rocketStateMcp.enable();
    await untilSent();

    expect(sentReports(requests)).toEqual([[undefined, undefined, ['tea']]]);
  });
});

describe.skipIf(!middlewareGetsStore)('zustandReporter().stopReporting()', () => {
  it('tells the server once that the label ended, and the store goes on working', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store, reporter } = createCart('cart/add');
    reporter.stopReporting();
    reporter.stopReporting();
    store.getState().add('tea');
    store.setState({ items: ['cake'] }, false, 'cart/filled');
    await untilSent();

    expect(store.getState().items).toEqual(['cake']);
    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended']);
  });

  it("puts the store's own `setState` back", () => {
    const setStatesSeen: unknown[] = [];
    const reporter = zustandReporter({ identify: 'Cart' });
    const store = createMiddlewareStore<CartState>(
      reporter((...creatorArguments: unknown[]) => {
        setStatesSeen.push((creatorArguments[2] as { setState: unknown }).setState);
        return { items: [], add: () => {} };
      }),
    );
    reporter.stopReporting();

    expect(store.setState).toBe(setStatesSeen[0]);
  });

  it('leaves a `setState` the app put on the store since in place', () => {
    const { store, reporter } = createCart();
    const setStateOfApp = vi.fn();
    store.setState = setStateOfApp;
    reporter.stopReporting();

    expect(store.setState).toBe(setStateOfApp);
  });
});

describe.skipIf(!middlewareGetsStore)('zustandReporter given more than one store', () => {
  /** Two stores made by one reporter, as a store made twice is. */
  function createTwoBaskets() {
    const reporter = zustandReporter({ identify: 'Basket' });
    reporters.push(reporter);
    const firstStore = createMiddlewareStore<CartState>(
      reporter(() => ({ items: ['first'], add: () => {} })),
    );
    const secondStore = createMiddlewareStore<CartState>(
      reporter(() => ({ items: ['second'], add: () => {} })),
    );
    return { reporter, firstStore, secondStore };
  }

  it('reports every store it made under the label, the one that changed last shown, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { firstStore, secondStore } = createTwoBaskets();
    firstStore.setState({ items: ['tea'] }, false, 'basket/filled');
    secondStore.setState({ items: ['jam'] }, false, 'basket/filled');
    firstStore.setState({ items: ['tea', 'cake'] }, false, 'basket/filled');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, ['first']],
      [undefined, undefined, ['second']],
      [{ type: 'basket/filled' }, undefined, ['tea']],
      [{ type: 'basket/filled' }, undefined, ['jam']],
      [{ type: 'basket/filled' }, undefined, ['tea', 'cake']],
    ]);
    expect(requests[0].batch.state).toMatchObject({ Basket: { items: ['tea', 'cake'] } });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toMatch(/as "Basket" \(zustand, then zustand\)/);
  });

  it('tells a session that starts later of the store that changed last', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    const { firstStore } = createTwoBaskets();
    firstStore.setState({ items: ['tea'] });
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toMatchObject({ Basket: { items: ['tea'] } });
  });

  it('tells the server once that the label ended when it is stopped, whichever store holds it, and reports no store after', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { reporter, firstStore, secondStore } = createTwoBaskets();
    firstStore.setState({ items: ['tea'] });
    reporter.stopReporting();
    reporter.stopReporting();
    secondStore.setState({ items: ['jam'] });
    firstStore.setState({ items: ['cake'] });
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Basket', 'Basket', 'Basket', 'Basket ended']);
    expect([firstStore.getState().items, secondStore.getState().items]).toEqual([
      ['cake'],
      ['jam'],
    ]);
  });

  it("puts the shown store's own `setState` back as it is stopped, and another's at its next change", () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setStatesSeen: unknown[] = [];
    const reporter = zustandReporter({ identify: 'Cart' });
    reporters.push(reporter);
    const creator = (...creatorArguments: unknown[]) => {
      setStatesSeen.push((creatorArguments[2] as { setState: unknown }).setState);
      return { items: [], add: () => {} };
    };
    const firstStore = createMiddlewareStore<CartState>(reporter(creator));
    const secondStore = createMiddlewareStore<CartState>(reporter(creator));
    reporter.stopReporting();

    expect(secondStore.setState).toBe(setStatesSeen[1]);
    expect(firstStore.setState).not.toBe(setStatesSeen[0]);
    firstStore.setState({ items: ['tea'] });
    expect(firstStore.setState).toBe(setStatesSeen[0]);
    expect(firstStore.getState().items).toEqual(['tea']);
  });

  it('reports a store it makes after it was stopped afresh', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { reporter, firstStore } = createTwoBaskets();
    reporter.stopReporting();
    const thirdStore = createMiddlewareStore<CartState>(
      reporter(() => ({ items: ['third'], add: () => {} })),
    );
    firstStore.setState({ items: ['tea'] });
    thirdStore.setState({ items: ['jam'] }, false, 'basket/filled');
    reporter.stopReporting();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual([
      'Basket',
      'Basket',
      'Basket ended',
      'Basket',
      'Basket',
      'Basket ended',
    ]);
    expect(sentEvents(requests).slice(3, 5)).toMatchObject([
      { value: { items: ['third'] } },
      { value: { items: ['jam'] }, action: { type: 'basket/filled' } },
    ]);
  });

  it('leaves a store another reporter took the label from quiet until it changes, and its stop then tells the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createCart('cart/add');
    const second = createCart('cart/add');
    first.store.getState().add('tea');
    second.store.getState().add('jam');
    first.reporter.stopReporting();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [{ type: 'cart/add' }, undefined, ['jam']],
    ]);
    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart', 'Cart', 'Cart']);
  });
});

describe('zustandReporter, where Zustand hands a middleware no store (before 0.2.1)', () => {
  it("hands the store's function on, and reports nothing", () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const set = vi.fn();
    const createState = (...creatorArguments: unknown[]) => ({ handed: creatorArguments });
    const reporter = zustandReporter({ identify: 'Cart' });
    const stateCreated = reporter(createState)(set, undefined, undefined);

    expect(stateCreated).toEqual({ handed: [set, undefined, undefined] });
    expect(requests).toHaveLength(0);
  });
});

// (Before Zustand 1, a write as the store is created fails in Zustand itself)
describe.skipIf(!isZustandAtLeast('1.0.0'))('zustandReporter, as a store is created', () => {
  it('never throws into a middleware outside it that writes while the store is created', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const writeAsCreated: ZustandMiddleware =
      (initializer) =>
      (set: (partial: object) => void, ...rest: unknown[]) => {
        const state = (initializer as (...creatorArguments: unknown[]) => object)(set, ...rest);
        set({ items: ['saved'] });
        return state;
      };
    const reporter = zustandReporter({ identify: 'Cart' });
    reporters.push(reporter);
    const store = createMiddlewareStore<CartState>(
      writeAsCreated(reporter(() => ({ items: [], add: () => {} }))),
    );
    await untilSent();

    expect(store.getState().items).toEqual([]);
    expect(sentReports(requests).map((report) => (report as unknown[])[2])).toEqual([
      [],
      ['saved'],
    ]);
  });
});
