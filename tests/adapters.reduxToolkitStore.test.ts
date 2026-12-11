import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  configureStore,
  createSlice,
  prepareAutoBatched,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reportReduxStore } from '../src/adapters/redux';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { isToolkitAtLeast } from './adapters.reduxToolkitVersion';

const counterReducer = (count = 0, action: UnknownAction) =>
  action.type === 'counter/increased' ? count + 1 : count;

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportReduxStore, for a Redux Toolkit store', () => {
  it('reports the state of every slice as one state, after every change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartSlice = createSlice({
      name: 'cart',
      initialState: { items: [] as string[] },
      reducers: {
        added: (cart, action: { payload: string }) => void cart.items.push(action.payload),
      },
    });
    const store = configureStore({ reducer: { cart: cartSlice.reducer, count: counterReducer } });
    stops.push(reportReduxStore(store, { identify: 'Shop' }));
    store.dispatch(cartSlice.actions.added('tea'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { cart: { items: [] }, count: 0 },
      { cart: { items: ['tea'] }, count: 0 },
    ]);
  });
});

/** Two actions Toolkit's `autoBatchEnhancer` batches. Made in a test: Toolkit 1.9 added it. */
function createBatchedCounterSlice() {
  return createSlice({
    name: 'counter',
    initialState: 0,
    reducers: {
      increased: {
        reducer: (count) => count + 1,
        prepare: prepareAutoBatched<void>(),
      },
    },
  });
}

/** Past the end of the tick in Node, where `autoBatchEnhancer` notifies the listeners. */
const untilListenersHeard = () => new Promise((resolve) => setTimeout(resolve, 30));

describe.skipIf(!isToolkitAtLeast(2, 0))(
  "reportReduxStore, and the `autoBatchEnhancer` of Toolkit 2's `configureStore`",
  () => {
    it('reports auto-batched actions dispatched in one tick as one change, on a store made with the defaults', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const counterSlice = createBatchedCounterSlice();
      const store = configureStore({ reducer: counterSlice.reducer });
      stops.push(reportReduxStore(store, { identify: 'Counter' }));
      store.dispatch(counterSlice.actions.increased());
      store.dispatch(counterSlice.actions.increased());
      await untilListenersHeard();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 2]);
    });

    it('reports each of them when the store is made with `autoBatch: false`', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const counterSlice = createBatchedCounterSlice();
      const store = configureStore({
        reducer: counterSlice.reducer,
        enhancers: (getDefaultEnhancers) => getDefaultEnhancers({ autoBatch: false }),
      });
      stops.push(reportReduxStore(store, { identify: 'Counter' }));
      store.dispatch(counterSlice.actions.increased());
      store.dispatch(counterSlice.actions.increased());
      await untilListenersHeard();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1, 2]);
    });
  },
);
