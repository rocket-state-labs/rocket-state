import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore, zustandReporter } from '../src/adapters/zustand';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import {
  createAsyncStorage,
  createMiddlewareStore,
  createSyncStorage,
  createTestStore,
  hydratesAsCreated,
  isZustandAtLeast,
  middlewares,
  persistOptions,
  type MiddlewareStore,
  type NamedSet,
  type ZustandMiddleware,
  untilHydrated,
} from './adapters.zustandStores';

/**
 * Where a change came from, as both ways of reporting a store tell it: a hydration of
 * the `persist` middleware (origin `persist`), and a reset to the state the store was
 * created with (origin `reset`).
 */

const persist = middlewares.persist as ZustandMiddleware;

interface CartState {
  items: string[];
  add: (item: string) => void;
}

const createCartState = (set: NamedSet<CartState>): CartState => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
});

/** What storage holds of a cart, as `persist` writes it. */
const storedCart = (items: string[]) => ({
  cart: JSON.stringify({ state: { items }, version: 0 }),
});

const stops: Array<() => void> = [];

/** A cart with the reporter inside `persist`, the place the reporter's doc comment gives it. */
function createPersistedCart(storage: object, moreOptions: object = {}) {
  const reporter = zustandReporter({ identify: 'Cart' });
  stops.push(() => reporter.stopReporting());
  return createMiddlewareStore<CartState>(
    persist(reporter(createCartState), persistOptions('cart', storage, moreOptions)),
  );
}

/** Every report as `[action, origin, items]`. */
function sentReports(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map((event) => [
    event.action,
    event.origin,
    (event.value as { items: string[] }).items,
  ]);
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

// (`store.persist.hasHydrated()` is there from Zustand 3.6.3 on)
describe.skipIf(!isZustandAtLeast('3.6.3'))('zustandReporter inside `persist`', () => {
  it('reports the hydration from synchronous storage, made as the store is created, with the origin `persist`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createPersistedCart(createSyncStorage(storedCart(['saved'])));
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, 'persist', ['saved']],
    ]);
  });

  it("tells the app's writes made while asynchronous storage answers from the hydration", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage(storedCart(['saved']));
    const store = createPersistedCart(storage);
    store.getState().add('tea');
    store.setState({ items: ['cake'] });
    await storage.answerReads();
    store.getState().add('jam');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [undefined, undefined, ['cake']],
      [undefined, 'persist', ['saved']],
      [{ type: 'cart/add' }, undefined, ['saved', 'jam']],
    ]);
  });

  it('reports a hydration that found nothing stored with the origin `persist` and no change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage();
    createPersistedCart(storage);
    await storage.answerReads();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, 'persist', []],
    ]);
  });

  it("never calls the app's writes `persist` after a hydration that failed", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage();
    const reporter = zustandReporter({ identify: 'Cart' });
    stops.push(() => reporter.stopReporting());
    const store = createMiddlewareStore<CartState>(
      persist(reporter(createCartState), persistOptions('broken', storage)),
    );
    await storage.answerReads();
    store.getState().add('tea');
    store.setState({ items: [] });
    await untilSent();

    expect(store.persist?.hasHydrated()).toBe(false);
    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [undefined, undefined, []],
    ]);
  });

  it('reports what `rehydrate()` changed with the origin `persist`', async () => {
    const requests = captureRequests();
    const stored = storedCart(['saved']);
    const store = createPersistedCart(createSyncStorage(stored));
    // (Zustand 4.2.0 hydrates after the store is created: this is about the next hydration)
    await untilHydrated(store);
    rocketStateMcp.enable();
    stored.cart = JSON.stringify({ state: { items: ['from another tab'] }, version: 0 });
    await store.persist?.rehydrate();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, ['saved']],
      [undefined, 'persist', ['from another tab']],
    ]);
  });

  it('reports a hydration a listener of the app starts during a write as not that write', async () => {
    const requests = captureRequests();
    const stored = storedCart(['saved']);
    const store = createPersistedCart(createSyncStorage(stored));
    await untilHydrated(store);
    rocketStateMcp.enable();
    const unsubscribe = store.subscribe(() => {
      unsubscribe();
      stored.cart = JSON.stringify({ state: { items: ['from another tab'] }, version: 0 });
      void store.persist?.rehydrate();
    });
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, ['saved']],
      [{ type: 'cart/add' }, undefined, ['saved', 'tea']],
      [undefined, 'persist', ['from another tab']],
    ]);
  });

  it('reports a hydration with no origin when the reporter is outside `persist`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage(storedCart(['saved']));
    const reporter = zustandReporter({ identify: 'Cart' });
    stops.push(() => reporter.stopReporting());
    createMiddlewareStore<CartState>(
      reporter(persist(createCartState, persistOptions('cart', storage))),
    );
    await storage.answerReads();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, undefined, ['saved']],
    ]);
  });
});

// (`onFinishHydration` is there from Zustand 3.6.5 on: before, nothing says when a hydration starts)
describe.skipIf(!isZustandAtLeast('3.6.5'))('reportZustandStore of a store with `persist`', () => {
  function createUnreportedCart(storage: object, moreOptions: object = {}) {
    return createMiddlewareStore<CartState>(
      persist(createCartState, persistOptions('cart', storage, moreOptions)),
    );
  }

  function report(store: MiddlewareStore<CartState>) {
    stops.push(reportZustandStore(store, { identify: 'Cart' }));
  }

  it.runIf(hydratesAsCreated())(
    'reports first what synchronous storage held: the store was hydrated as it was created',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      report(createUnreportedCart(createSyncStorage(storedCart(['saved']))));
      await untilSent();

      expect(sentReports(requests)).toEqual([[undefined, undefined, ['saved']]]);
    },
  );

  // (Zustand 4.2.0's `storage` option hydrates after a promise, synchronous storage too)
  it.skipIf(hydratesAsCreated())(
    'reports the hydration from synchronous storage with the origin `persist` where it ends after the store is created',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createUnreportedCart(createSyncStorage(storedCart(['saved'])));
      report(store);
      await untilHydrated(store);
      await untilSent();

      expect(sentReports(requests)).toEqual([
        [undefined, undefined, []],
        [undefined, 'persist', ['saved']],
      ]);
    },
  );

  it('reports the hydration from asynchronous storage with the origin `persist`, and the next change without', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage(storedCart(['saved']));
    const store = createUnreportedCart(storage);
    report(store);
    await storage.answerReads();
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, 'persist', ['saved']],
      [undefined, undefined, ['saved', 'tea']],
    ]);
  });

  it("takes the app's first write while asynchronous storage answers for the hydration, as its doc comment says", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage(storedCart(['saved']));
    const store = createUnreportedCart(storage);
    report(store);
    store.getState().add('tea');
    await storage.answerReads();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, 'persist', ['tea']],
      [undefined, undefined, ['saved']],
    ]);
  });

  it('calls the first change after a failed hydration `persist`, and no later one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const storage = createAsyncStorage();
    const store = createMiddlewareStore<CartState>(
      persist(createCartState, persistOptions('broken', storage)),
    );
    report(store);
    await storage.answerReads();
    store.getState().add('tea');
    store.getState().add('jam');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, 'persist', ['tea']],
      [undefined, undefined, ['tea', 'jam']],
    ]);
  });

  it('reports what `rehydrate()` changed with the origin `persist`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const stored = storedCart(['saved']);
    const store = createUnreportedCart(createSyncStorage(stored));
    await untilHydrated(store);
    report(store);
    stored.cart = JSON.stringify({ state: { items: ['from another tab'] }, version: 0 });
    await store.persist?.rehydrate();
    store.getState().add('tea');
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, ['saved']],
      [undefined, 'persist', ['from another tab']],
      [undefined, undefined, ['from another tab', 'tea']],
    ]);
  });

  it('says nothing of a hydration after it was ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createUnreportedCart(createSyncStorage(storedCart(['saved'])));
    const stop = reportZustandStore(store, { identify: 'Cart' });
    stop();
    await store.persist?.rehydrate();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended']);
  });
});

describe('reportZustandStore of a store with `persist`, when hydration was skipped', () => {
  /** `true` where `persist` reads nothing from storage as it creates a store. */
  function skipsHydration(): boolean {
    let storageWasRead = false;
    const storage = createSyncStorage();
    const readingStorage = {
      ...storage,
      getItem: (name: string) => {
        storageWasRead = true;
        return storage.getItem(name);
      },
    };
    createMiddlewareStore<CartState>(
      persist(createCartState, persistOptions('cart', readingStorage, { skipHydration: true })),
    );
    return !storageWasRead;
  }

  // (`skipHydration` is an option of Zustand 4.4 and later: a release without it reads the
  // storage as it creates the store, Zustand 4.2.0 as well, which hydrates later)
  const skips = isZustandAtLeast('3.6.5') && skipsHydration();

  it.skipIf(!skips)(
    "reports the app's writes before `rehydrate()` without an origin, and what it changed with `persist`",
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const stored: Record<string, string> = {};
      const store = createMiddlewareStore<CartState>(
        persist(
          createCartState,
          persistOptions('cart', createSyncStorage(stored), { skipHydration: true }),
        ),
      );
      stops.push(reportZustandStore(store, { identify: 'Cart' }));
      store.getState().add('tea');
      // (Another tab of the app writes to the storage)
      Object.assign(stored, storedCart(['saved']));
      await store.persist?.rehydrate();
      await untilSent();

      expect(sentReports(requests)).toEqual([
        [undefined, undefined, []],
        [undefined, undefined, ['tea']],
        [undefined, 'persist', ['saved']],
      ]);
    },
  );
});

describe('reportZustandStore of a store that is not quite Zustand', () => {
  /** A store that answers what the adapter asks, holding `extra` beside. */
  function createHandMadeStore(extra: object) {
    let state = { items: [] as string[] };
    const listeners = new Set<() => void>();
    return {
      getState: () => state,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      write: (items: string[]) => {
        state = { items };
        listeners.forEach((listener) => listener());
      },
      ...extra,
    };
  }

  it('reads the hydration under way of a `persist` with no `getOptions`, as Zustand 3.6.5 to 3.7.2 have it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createHandMadeStore({
      persist: {
        hasHydrated: () => false,
        onHydrate: () => () => {},
        onFinishHydration: () => () => {},
      },
    });
    stops.push(reportZustandStore(store, { identify: 'Cart' }));
    store.write(['saved']);
    await untilSent();

    expect(sentReports(requests)[1]).toEqual([undefined, 'persist', ['saved']]);
  });

  it("gives no origin, and never throws, for a `persist` that is not the middleware's", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createHandMadeStore({ persist: 'yes', getInitialState: 'no' });
    stops.push(reportZustandStore(store, { identify: 'Cart' }));
    store.write(['tea']);
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [undefined, undefined, ['tea']],
    ]);
  });
});

/**
 * The reset of Zustand's testing guide: `store.setState(initialState, true)`, with the
 * state `store.getInitialState()` returned as the store was made.
 */
// (`getInitialState` is there from Zustand 4.5.0 on)
describe.skipIf(!isZustandAtLeast('4.5.0'))('the origin `reset`', () => {
  function resetAsTheTestingGuide(store: MiddlewareStore<CartState>): () => void {
    const initialState = (store.getInitialState as () => CartState)();
    return () => store.setState(initialState, true);
  }

  it('is given by zustandReporter to a change back to the state the store was created with', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = zustandReporter({ identify: 'Cart' });
    stops.push(() => reporter.stopReporting());
    const store = createMiddlewareStore<CartState>(reporter(createCartState));
    const reset = resetAsTheTestingGuide(store);
    store.getState().add('tea');
    reset();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [undefined, undefined, []],
      [{ type: 'cart/add' }, undefined, ['tea']],
      [undefined, 'reset', []],
    ]);
  });

  it('is given by reportZustandStore too', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createTestStore<CartState>(createCartState) as MiddlewareStore<CartState>;
    stops.push(reportZustandStore(store, { identify: 'Cart' }));
    const reset = resetAsTheTestingGuide(store);
    store.getState().add('tea');
    reset();
    await untilSent();

    expect(sentReports(requests).map((report) => (report as unknown[])[1])).toEqual([
      undefined,
      undefined,
      'reset',
    ]);
  });

  it('is not given to a reset that merges the initial state into a new object', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createTestStore<CartState>(createCartState) as MiddlewareStore<CartState>;
    stops.push(reportZustandStore(store, { identify: 'Cart' }));
    store.getState().add('tea');
    store.setState({ ...(store.getInitialState as () => CartState)() });
    await untilSent();

    expect(sentReports(requests)[2]).toEqual([undefined, undefined, []]);
  });
});
