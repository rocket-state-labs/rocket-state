import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore, type ZustandStore } from '../src/adapters/zustand';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * These tests run against every release of Zustand the adapter supports, and the way a
 * store is made changed between them: `createStore` of `zustand/vanilla` and `create` of
 * `zustand` are named exports from Zustand 4.3 on and default exports before; there is no
 * `zustand/vanilla` before Zustand 3; and before Zustand 3 `create()` returns
 * `[useStore, api]`, where `api` is the store. So Zustand is loaded here, not imported
 * by name.
 */

type SetState<State> = (partial: Partial<State> | ((state: State) => Partial<State>)) => void;
type StoreCreator = <State>(createState: (set: SetState<State>) => State) => unknown;

/** A store as the tests use it. `setState` is missing before Zustand 0.1. */
interface TestStore<State> extends ZustandStore {
  getState(): State;
  setState?: SetState<State>;
}

/**
 * The function an entry of Zustand exports under `name`, or as its default export. A
 * CommonJS entry loaded with `import()` may hold its default export one level down.
 */
function findCreator(entry: unknown, name: string): StoreCreator | undefined {
  if (typeof entry !== 'object' || entry === null) {
    return undefined;
  }
  const exported = entry as Record<string, unknown>;
  if (typeof exported[name] === 'function') {
    return exported[name] as StoreCreator;
  }
  if (typeof exported.default === 'function') {
    return exported.default as StoreCreator;
  }
  return findCreator(exported.default, name);
}

/**
 * `undefined` where the `zustand` entry cannot be loaded as it is published: from 3.0.0
 * to 3.5.3 it needs `@babel/runtime` or a global `regeneratorRuntime`, which an app of
 * that time had and this repository does not. `zustand/vanilla` loads in those releases,
 * and its store is what the tests then use.
 */
const createHook = findCreator(
  await import('zustand')
    // (3.4.0 and 3.5.3 load, and throw as `create()` is first called)
    .then((entry) => (findCreator(entry, 'create')?.(() => ({})), entry))
    .catch(() => undefined),
  'create',
);
const createVanillaStore = findCreator(
  await import('zustand/vanilla').catch(() => undefined),
  'createStore',
);

function createTestStore<State>(createState: (set: SetState<State>) => State): TestStore<State> {
  if (createVanillaStore !== undefined) {
    return createVanillaStore(createState) as TestStore<State>;
  }
  return ((createHook as StoreCreator)(createState) as [unknown, TestStore<State>])[1];
}

/** From Zustand 3 on, the hook `create()` returns is a store as well. */
const hookIsAStore = createHook !== undefined && !Array.isArray(createHook(() => ({})));

interface CartState {
  items: string[];
  add: (item: string) => void;
  empty: () => void;
}

function createCartStore() {
  return createTestStore<CartState>((set) => ({
    items: [],
    add: (item) => set((state) => ({ items: [...state.items, item] })),
    empty: () => set({ items: [] }),
  }));
}

/** The functions a store holds beside its data, as the wire writes them: named, never called. */
const ACTIONS = {
  add: { __type: 'Function', value: 'add' },
  empty: { __type: 'Function', value: 'empty' },
};

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportZustandStore', () => {
  it('reports what the store holds as it is connected, its functions by their names', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart']);
    expect(requests[0].batch.state).toEqual({ Cart: { items: [], ...ACTIONS } });
  });

  it('reports every change the store makes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));
    cartStore.getState().add('tea');
    cartStore.getState().empty();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], ...ACTIONS },
      { items: ['tea'], ...ACTIONS },
      { items: [], ...ACTIONS },
    ]);
  });

  // (Zustand 0.0 has no `setState` on the store: only the store's own functions write)
  it.skipIf(createCartStore().setState === undefined)(
    'reports a change written from outside the store with `setState()`',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const cartStore = createCartStore();
      stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));
      cartStore.setState?.({ items: ['cake'] });
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { items: [], ...ACTIONS },
        { items: ['cake'], ...ACTIONS },
      ]);
    },
  );

  // (Before Zustand 3, `create()` returns `[useStore, api]`: `api` is the store, as above)
  it.skipIf(!hookIsAStore)(
    'reports a store made with `create()`, the hook, as one made with `createStore()`',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const useCounter = (createHook as StoreCreator)<{ count: number }>(() => ({
        count: 0,
      })) as TestStore<{
        count: number;
      }>;
      stops.push(reportZustandStore(useCounter, { identify: 'Counter' }));
      useCounter.setState?.({ count: 1 });
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { count: 0 },
        { count: 1 },
      ]);
    },
  );

  it('stops listening to the store when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartStore = createCartStore();
    const stop = reportZustandStore(cartStore, { identify: 'Cart' });
    stop();
    cartStore.getState().add('tea');
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('leaves the store working as before while no session is on', () => {
    const requests = captureRequests();
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));
    cartStore.getState().add('tea');

    expect(cartStore.getState().items).toEqual(['tea']);
    expect(requests).toHaveLength(0);
  });
});
