import { describe, it, expect, vi, afterEach } from 'vitest';
import { create } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

interface CartState {
  items: string[];
  add: (item: string) => void;
}

function createCartStore() {
  return createStore<CartState>((set) => ({
    items: [],
    add: (item) => set((state) => ({ items: [...state.items, item] })),
  }));
}

/** A function a store holds beside its data, as the wire writes it: named, never called. */
const ADD = { __type: 'Function', value: 'add' };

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
    expect(requests[0].batch.state).toEqual({ Cart: { items: [], add: ADD } });
  });

  it('reports every change the store makes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));
    cartStore.getState().add('tea');
    cartStore.setState({ items: [] });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], add: ADD },
      { items: ['tea'], add: ADD },
      { items: [], add: ADD },
    ]);
  });

  it('reports a store made with `create()`, the hook, as one made with `createStore()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const useCounter = create<{ count: number }>(() => ({ count: 0 }));
    stops.push(reportZustandStore(useCounter, { identify: 'Counter' }));
    useCounter.setState({ count: 1 });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ count: 0 }, { count: 1 }]);
  });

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
