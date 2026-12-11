import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import {
  canReplace,
  createHook,
  createTestStore,
  hookIsAStore,
  type StoreCreator,
  type TestStore,
} from './adapters.zustandStores';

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

interface CounterState {
  count: number;
  setCount: (count: number) => void;
}

/** A store that writes with a function of its own, which every release of Zustand has. */
function createCounterStore() {
  return createTestStore<CounterState>((set) => ({
    count: 0,
    setCount: (count) => set({ count }),
  }));
}

/** The counts the events carried, in the order they were reported. */
function sentCounts(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map((event) => (event.value as { count: number }).count);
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
  vi.restoreAllMocks();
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
    stop();
    cartStore.getState().add('tea');
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended']);
  });

  it('lets the one of two stores under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstStore = createCartStore();
    const secondStore = createCartStore();
    const stopFirst = reportZustandStore(firstStore, { identify: 'Cart' });
    stops.push(reportZustandStore(secondStore, { identify: 'Cart' }));
    firstStore.getState().add('tea');
    secondStore.getState().add('jam');
    stopFirst();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart', 'Cart', 'Cart']);
    expect(sentEvents(requests).map((event) => (event.value as { items: string[] }).items)).toEqual(
      [[], [], ['tea'], ['jam']],
    );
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

describe('reportZustandStore, when a listener of the app writes to the store', () => {
  it('reports the state that write left once, when the listener is called before the adapter', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counterStore = createCounterStore();
    counterStore.subscribe(() => {
      if (counterStore.getState().count === 1) {
        counterStore.getState().setCount(2);
      }
    });
    stops.push(reportZustandStore(counterStore, { identify: 'Counter' }));
    counterStore.getState().setCount(1);
    await untilSent();

    expect(sentCounts(requests)).toEqual([0, 2]);
  });

  it('reports both states, in order, when the listener is called after the adapter', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counterStore = createCounterStore();
    stops.push(reportZustandStore(counterStore, { identify: 'Counter' }));
    counterStore.subscribe(() => {
      if (counterStore.getState().count === 1) {
        counterStore.getState().setCount(2);
      }
    });
    counterStore.getState().setCount(1);
    await untilSent();

    expect(sentCounts(requests)).toEqual([0, 1, 2]);
  });
});

describe('reportZustandStore, for every state the store announces', () => {
  it('reports a change made while no session was on to the session that starts, and the next one', async () => {
    const requests = captureRequests();
    const counterStore = createCounterStore();
    stops.push(reportZustandStore(counterStore, { identify: 'Counter' }));
    counterStore.getState().setCount(1);
    rocketStateMcp.enable();
    counterStore.getState().setCount(2);
    await untilSent();

    expect(sentCounts(requests)).toEqual([1, 2]);
  });

  it('reports a write that leaves every value as it was, which is a new state', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counterStore = createCounterStore();
    stops.push(reportZustandStore(counterStore, { identify: 'Counter' }));
    counterStore.getState().setCount(0);
    await untilSent();

    expect(sentCounts(requests)).toEqual([0, 0]);
  });

  // (`setState(state, true)` replaces the state from Zustand 3 on)
  it.skipIf(!canReplace(createCounterStore()))(
    'reports the store going back to a state object it held before',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const counterStore = createCounterStore();
      const firstState = counterStore.getState();
      stops.push(reportZustandStore(counterStore, { identify: 'Counter' }));
      counterStore.getState().setCount(1);
      counterStore.setState?.(firstState, true);
      await untilSent();

      expect(sentCounts(requests)).toEqual([0, 1, 0]);
    },
  );

  it.skipIf(!canReplace(createCounterStore()))(
    'reports every change of a store whose state is a primitive',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const scoreStore = createTestStore<number>(() => 0);
      stops.push(reportZustandStore(scoreStore, { identify: 'Score' }));
      scoreStore.setState?.(1, true);
      scoreStore.setState?.(0, true);
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1, 0]);
    },
  );
});
