import { describe, it, expect, vi, afterEach } from 'vitest';
import { createAsyncThunk, createSlice, unwrapResult } from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { isToolkitAtLeast, configureStoreOnAnyToolkit } from './adapters.reduxToolkitVersion';

interface CartState {
  items: Array<{ id: number; qty: number }>;
  status: 'idle' | 'loading' | 'failed';
}

/** Every reporter a test made, ended in `afterEach`. */
const reporters: ReduxReporter[] = [];

/**
 * A store with an async thunk that loads the cart. Made in each test, not as the file
 * loads: `createAsyncThunk` came in Toolkit 1.3, and before it these tests are skipped.
 */
function createThunkShop() {
  const loadCart = createAsyncThunk('cart/load', async (customerId: number) => {
    if (customerId < 0) {
      throw new Error('No such customer');
    }
    return [{ id: 7, qty: 1 }];
  });
  const cartSlice = createSlice({
    name: 'cart',
    initialState: { items: [], status: 'idle' } as CartState,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(loadCart.pending, (cart) => {
          cart.status = 'loading';
        })
        .addCase(loadCart.fulfilled, (cart, action) => {
          cart.items = action.payload;
          cart.status = 'idle';
        })
        .addCase(loadCart.rejected, (cart) => {
          cart.status = 'failed';
        });
    },
  });
  const reporter = reduxReporter({ identify: 'Shop' });
  reporters.push(reporter);
  const store = configureStoreOnAnyToolkit({
    reducer: { cart: cartSlice.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
  return { store, loadCart };
}

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe.skipIf(!isToolkitAtLeast(1, 3))(
  'reduxReporter and an async thunk of Redux Toolkit',
  () => {
    it('reports the pending and fulfilled actions, with their meta, and not the thunk', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { store, loadCart } = createThunkShop();
      const fulfilled = await store.dispatch(loadCart(1));
      await untilSent();

      const [, pendingEvent, fulfilledEvent] = sentEvents(requests);
      expect(sentEvents(requests)).toHaveLength(3);
      expect(pendingEvent.action).toMatchObject({ type: 'cart/load/pending', meta: { arg: 1 } });
      expect(pendingEvent.value).toEqual({ cart: { items: [], status: 'loading' } });
      // (Toolkit's meta grew over the versions, `requestStatus` in 1.5: it is reported whole)
      expect(fulfilledEvent.action).toEqual({
        type: 'cart/load/fulfilled',
        payload: [{ id: 7, qty: 1 }],
        meta: fulfilled.meta,
      });
      expect(fulfilledEvent.value).toEqual({
        cart: { items: [{ id: 7, qty: 1 }], status: 'idle' },
      });
    });

    it('reports the rejected action with the error Toolkit made of it', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { store, loadCart } = createThunkShop();
      const rejected = await store.dispatch(loadCart(-1));
      await untilSent();

      const rejectedEvent = sentEvents(requests)[2];
      expect(rejectedEvent.action).toMatchObject({
        type: 'cart/load/rejected',
        error: { name: 'Error', message: 'No such customer' },
        meta: { arg: -1, requestId: rejected.meta.requestId },
      });
      expect(rejectedEvent.action).toEqual(JSON.parse(JSON.stringify(rejected)));
      expect(rejectedEvent.value).toMatchObject({ cart: { status: 'failed' } });
    });

    it("leaves the thunk's promise, with `abort`, as Toolkit returns it", async () => {
      captureRequests();
      rocketStateMcp.enable();
      const { store, loadCart } = createThunkShop();
      const loading = store.dispatch(loadCart(1));

      expect(typeof loading.abort).toBe('function');
      expect(unwrapResult(await loading)).toEqual([{ id: 7, qty: 1 }]);
    });

    it.skipIf(!isToolkitAtLeast(1, 6))(
      "leaves the thunk's promise its `unwrap`, which Toolkit 1.6 added",
      async () => {
        captureRequests();
        rocketStateMcp.enable();
        const { store, loadCart } = createThunkShop();

        await expect(store.dispatch(loadCart(1)).unwrap()).resolves.toEqual([{ id: 7, qty: 1 }]);
      },
    );

    it("trips neither of Toolkit's serializability and immutability checks", async () => {
      captureRequests();
      rocketStateMcp.enable();
      const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { store, loadCart } = createThunkShop();
      await store.dispatch(loadCart(1));
      await store.dispatch(loadCart(-1));
      await untilSent();

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });
  },
);
