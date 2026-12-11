import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { zustandReporter } from '../src/adapters/zustand';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import {
  createMiddlewareStore,
  isZustandAtLeast,
  middlewares,
  type NamedSet,
  type ZustandMiddleware,
} from './adapters.zustandStores';

/**
 * `zustandReporter()` among Zustand's own middlewares, written in the orders an app
 * writes them, on every release that has each middleware.
 */

const { devtools, redux, immer, subscribeWithSelector, combine } = middlewares;

interface CartState {
  items: string[];
  add: (item: string) => void;
}

const reporters: Array<{ stopReporting(): void }> = [];

function createReporter() {
  const reporter = zustandReporter({ identify: 'Cart' });
  reporters.push(reporter);
  return reporter;
}

/** The function that makes a cart, whose `add` names its write `cart/add`. */
const createCartState = (set: NamedSet<CartState>): CartState => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
});

/** The actions the reports carried, after the one of the store as it was created. */
function sentActions(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests)
    .slice(1)
    .map((event) => event.action);
}

/**
 * The Redux DevTools extension, as `devtools` finds it on `window`: what it was sent is
 * kept, to show that `devtools` is still told every name.
 */
function installDevtoolsExtension(): unknown[] {
  const actionsSent: unknown[] = [];
  const connection = {
    init: () => {},
    send: (action: unknown) => {
      actionsSent.push(action);
    },
    subscribe: () => () => {},
    unsubscribe: () => {},
    error: () => {},
  };
  stubBrowserWindow({ __REDUX_DEVTOOLS_EXTENSION__: { connect: () => connection } });
  return actionsSent;
}

/**
 * The `window` of a page, its own `top`: `devtools` looks there for the extension, and
 * the one of Zustand 3.6.6 throws where there is no `window` at all.
 */
function stubBrowserWindow(extensions: object = {}): void {
  const browserWindow: Record<string, unknown> = { ...extensions };
  browserWindow.top = browserWindow;
  vi.stubGlobal('window', browserWindow);
}

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe.skipIf(devtools === undefined)('zustandReporter inside `devtools`', () => {
  it('reports every name, with no extension installed', async () => {
    stubBrowserWindow();
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<CartState>(
      (devtools as ZustandMiddleware)(createReporter()(createCartState)),
    );
    store.getState().add('tea');
    await untilSent();

    expect(sentActions(requests)).toEqual([{ type: 'cart/add' }]);
  });

  // (`devtools` takes a name as the third argument of `set` from Zustand 3.1.0 on)
  it.skipIf(!isZustandAtLeast('3.1.0'))(
    "reports the name of every write of the store's functions with the extension installed, and `devtools` is sent it too",
    async () => {
      const actionsSent = installDevtoolsExtension();
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createMiddlewareStore<CartState>(
        (devtools as ZustandMiddleware)(createReporter()(createCartState)),
      );
      store.getState().add('tea');
      await untilSent();

      expect(sentActions(requests)).toEqual([{ type: 'cart/add' }]);
      // (Zustand sends a name as it was given before 3.6.6)
      expect(actionsSent).toEqual([isZustandAtLeast('3.6.6') ? { type: 'cart/add' } : 'cart/add']);
    },
  );

  // (Before Zustand 3.6.6, `devtools` puts a `setState` of its own on the store after the
  // reporter, which passes a write on without its name)
  it.skipIf(!isZustandAtLeast('3.6.6'))(
    'reports the name of a `store.setState()` with the extension installed',
    async () => {
      const actionsSent = installDevtoolsExtension();
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createMiddlewareStore<CartState>(
        (devtools as ZustandMiddleware)(createReporter()(createCartState), { name: 'Cart' }),
      );
      store.setState({ items: ['cake'] }, false, 'cart/filled');
      await untilSent();

      expect(sentActions(requests)).toEqual([{ type: 'cart/filled' }]);
      expect(actionsSent).toEqual([{ type: 'cart/filled' }]);
    },
  );
});

describe.skipIf(devtools === undefined || !isZustandAtLeast('3.1.0'))(
  'zustandReporter outside `devtools`',
  () => {
    it('reports every change with no action while the extension is installed: `devtools` passes a write on without its name', async () => {
      installDevtoolsExtension();
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createMiddlewareStore<CartState>(
        createReporter()((devtools as ZustandMiddleware)(createCartState, { name: 'Cart' })),
      );
      store.getState().add('tea');
      await untilSent();

      expect(sentActions(requests)).toEqual([undefined]);
      expect(store.getState().items).toEqual(['tea']);
    });

    it('reports every name with no extension installed: `devtools` hands the `set` on as it is', async () => {
      stubBrowserWindow();
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createMiddlewareStore<CartState>(
        createReporter()((devtools as ZustandMiddleware)(createCartState, { name: 'Cart' })),
      );
      store.getState().add('tea');
      await untilSent();

      expect(sentActions(requests)).toEqual([{ type: 'cart/add' }]);
    });
  },
);

// (From Zustand 3.6.6 on, `redux` passes the action it dispatches to `set`)
describe.skipIf(!isZustandAtLeast('3.6.6'))('zustandReporter with `redux`', () => {
  type CounterAction = { type: 'inc' } | { type: 'add'; by: number };
  const countReducer = (state: { count: number }, action: CounterAction) => ({
    count: state.count + (action.type === 'inc' ? 1 : action.by),
  });

  it('reports every action dispatched as it was given, inside `devtools`', async () => {
    stubBrowserWindow();
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<{ count: number }>(
      (devtools as ZustandMiddleware)(
        createReporter()((redux as ZustandMiddleware)(countReducer, { count: 0 })),
      ),
    );
    store.dispatch?.({ type: 'inc' });
    store.dispatch?.({ type: 'add', by: 5 });
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.action, event.value])).toEqual([
      [undefined, { count: 0, dispatch: { __type: 'Function', value: 'dispatch' } }],
      [{ type: 'inc' }, { count: 1, dispatch: { __type: 'Function', value: 'dispatch' } }],
      [
        { type: 'add', by: 5 },
        { count: 6, dispatch: { __type: 'Function', value: 'dispatch' } },
      ],
    ]);
  });
});

describe.skipIf(immer === undefined)('zustandReporter with `immer`', () => {
  type DraftSet = (write: (cart: CartState) => void, replace: boolean, action: string) => void;
  const createDraftCart = (set: DraftSet) => ({
    items: [],
    add: (item: string) => set((cart) => void cart.items.push(item), false, 'cart/add'),
  });

  it('reports a write to a draft with its name, inside `immer`', async () => {
    stubBrowserWindow();
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<CartState>(
      (devtools as ZustandMiddleware)(
        (immer as ZustandMiddleware)(createReporter()(createDraftCart)),
      ),
    );
    store.getState().add('tea');
    await untilSent();

    expect(sentEvents(requests).map((event) => event.action)).toEqual([
      undefined,
      { type: 'cart/add' },
    ]);
    expect(store.getState().items).toEqual(['tea']);
  });

  it('reports a write to a draft with its name, outside `immer`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<CartState>(
      createReporter()((immer as ZustandMiddleware)(createDraftCart)),
    );
    store.getState().add('tea');
    // (`immer` puts a `setState` that takes a function writing to a draft on the store)
    const setDraft = store.setState as unknown as DraftSet;
    setDraft((cart) => void cart.items.push('cake'), false, 'cart/cake');
    await untilSent();

    expect(sentActions(requests)).toEqual([{ type: 'cart/add' }, { type: 'cart/cake' }]);
    expect(store.getState().items).toEqual(['tea', 'cake']);
  });
});

describe.skipIf(subscribeWithSelector === undefined)(
  'zustandReporter with `subscribeWithSelector`',
  () => {
    it("reports every change, and the app's listeners of a slice are called as before", async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createMiddlewareStore<CartState>(
        (subscribeWithSelector as ZustandMiddleware)(createReporter()(createCartState)),
      );
      const sizesHeard: number[] = [];
      (store.subscribe as unknown as (selector: unknown, listener: unknown) => void)(
        (cart: CartState) => cart.items.length,
        (size: number) => sizesHeard.push(size),
      );
      store.getState().add('tea');
      await untilSent();

      expect(sentActions(requests)).toEqual([{ type: 'cart/add' }]);
      expect(sizesHeard).toEqual([1]);
    });
  },
);

describe.skipIf(combine === undefined)('zustandReporter with `combine`', () => {
  it("reports the whole state, `combine`'s part included, with every name", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<{ count: number; increase: () => void }>(
      createReporter()(
        (combine as ZustandMiddleware)({ count: 0 }, (set: NamedSet<{ count: number }>) => ({
          increase: () => set((counter) => ({ count: counter.count + 1 }), false, 'count/increase'),
        })),
      ),
    );
    store.getState().increase();
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.action, event.value])).toEqual([
      [undefined, { count: 0, increase: { __type: 'Function', value: 'increase' } }],
      [
        { type: 'count/increase' },
        { count: 1, increase: { __type: 'Function', value: 'increase' } },
      ],
    ]);
  });
});

describe.skipIf(devtools === undefined)('zustandReporter with the slices pattern', () => {
  interface ShopState {
    items: string[];
    user: string;
    add: (item: string) => void;
    rename: (user: string) => void;
  }
  const createCartSlice = (set: NamedSet<ShopState>) => ({
    items: [],
    add: (item: string) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
  });
  const createUserSlice = (set: NamedSet<ShopState>) => ({
    user: 'Ada',
    rename: (user: string) => set({ user }, false, 'user/rename'),
  });

  it('reports the write of each slice with its name', async () => {
    stubBrowserWindow();
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createMiddlewareStore<ShopState>(
      (devtools as ZustandMiddleware)(
        createReporter()((set: NamedSet<ShopState>) => ({
          ...createCartSlice(set),
          ...createUserSlice(set),
        })),
      ),
    );
    store.getState().add('tea');
    store.getState().rename('Grace');
    await untilSent();

    expect(sentActions(requests)).toEqual([{ type: 'cart/add' }, { type: 'user/rename' }]);
    expect(sentEvents(requests).map((event) => (event.value as ShopState).user)).toEqual([
      'Ada',
      'Ada',
      'Grace',
    ]);
  });
});
