import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import {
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
