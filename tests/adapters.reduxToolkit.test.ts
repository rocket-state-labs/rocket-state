import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  configureStore,
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

interface CartState {
  items: Array<{ id: number; qty: number }>;
  status: 'idle' | 'loading' | 'failed';
}

const loadCart = createAsyncThunk('cart/load', async (customerId: number) => {
  if (customerId < 0) {
    throw new Error('No such customer');
  }
  return [{ id: 7, qty: 1 }];
});

const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [], status: 'idle' } as CartState,
  reducers: {
    added(cart, action: PayloadAction<number>) {
      cart.items.push({ id: action.payload, qty: 1 });
    },
    cleared(cart) {
      cart.items = [];
    },
  },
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

const userSlice = createSlice({
  name: 'user',
  initialState: { name: 'Ada' },
  reducers: {
    renamed(user, action: PayloadAction<string>) {
      user.name = action.payload;
    },
  },
});

/** Every reporter a test made, ended in `afterEach`. */
const reporters: ReduxReporter[] = [];

function createShopStore() {
  const reporter = reduxReporter({ identify: 'Shop' });
  reporters.push(reporter);
  return configureStore({
    reducer: { cart: cartSlice.reducer, user: userSlice.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
}

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reduxReporter in a Redux Toolkit store', () => {
  it('reports the state of every slice as one state, under the one label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createShopStore();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Shop']);
    expect(requests[0].batch.state).toEqual({
      Shop: { cart: { items: [], status: 'idle' }, user: { name: 'Ada' } },
    });
  });

  it("reports a slice's action with its payload, and the state it left", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    store.dispatch(cartSlice.actions.added(7));
    store.dispatch(userSlice.actions.renamed('Grace'));
    await untilSent();

    const [, added, renamed] = sentEvents(requests);
    expect(added.action).toEqual({ type: 'cart/added', payload: 7 });
    expect(added.value).toEqual({
      cart: { items: [{ id: 7, qty: 1 }], status: 'idle' },
      user: { name: 'Ada' },
    });
    expect(renamed.action).toEqual({ type: 'user/renamed', payload: 'Grace' });
  });

  it("reports an async thunk's pending and fulfilled actions, with their meta, and not the thunk", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    const result = await store.dispatch(loadCart(1));
    await untilSent();

    const actions = sentEvents(requests)
      .slice(1)
      .map((event) => event.action as { type: string; meta: Record<string, unknown> });
    expect(actions.map((action) => action.type)).toEqual([
      'cart/load/pending',
      'cart/load/fulfilled',
    ]);
    expect(actions[1].meta).toEqual({
      arg: 1,
      requestId: result.meta.requestId,
      requestStatus: 'fulfilled',
    });
    expect(sentEvents(requests)[1].value).toMatchObject({ cart: { status: 'loading' } });
    expect(sentEvents(requests)[2].value).toMatchObject({
      cart: { items: [{ id: 7, qty: 1 }], status: 'idle' },
    });
  });

  it("reports an async thunk's rejected action with the error Toolkit made of it", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    await store.dispatch(loadCart(-1));
    await untilSent();

    const rejected = sentEvents(requests)[2];
    expect(rejected.action).toMatchObject({
      type: 'cart/load/rejected',
      error: { name: 'Error', message: 'No such customer' },
      meta: { arg: -1, requestStatus: 'rejected', rejectedWithValue: false },
    });
    expect(rejected.value).toMatchObject({ cart: { status: 'failed' } });
  });

  it("leaves the thunk's promise, its `unwrap` included, as Toolkit returns it", async () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    const loading = store.dispatch(loadCart(1));

    expect(typeof loading.abort).toBe('function');
    await expect(loading.unwrap()).resolves.toEqual([{ id: 7, qty: 1 }]);
  });

  it("trips neither of Toolkit's serializability and immutability checks", async () => {
    captureRequests();
    rocketStateMcp.enable();
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = createShopStore();
    store.dispatch(cartSlice.actions.added(7));
    store.dispatch(cartSlice.actions.cleared());
    await store.dispatch(loadCart(1));
    await untilSent();

    expect(warn).not.toHaveBeenCalled();
    // (The checks are on: an action they refuse is told of)
    store.dispatch({ type: 'cart/unknown', payload: new Date(0) });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('writes a value that is not serializable, in the state or the action, as the tags of the wire', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = reduxReporter({ identify: 'Shop' });
    reporters.push(reporter);
    const sessionSlice = createSlice({
      name: 'session',
      initialState: { openedAt: new Date(0), seen: new Set<string>() },
      reducers: {
        // (A new state, not a draft's: Immer drafts a `Set` only with its plugin)
        seen: (_session, action: PayloadAction<string>) => ({
          openedAt: new Date(0),
          seen: new Set([action.payload]),
        }),
      },
    });
    const store = configureStore({
      reducer: sessionSlice.reducer,
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }).concat(reporter),
    });
    store.dispatch({ ...sessionSlice.actions.seen('tea'), meta: { onDone: function done() {} } });
    await untilSent();

    const seen = sentEvents(requests)[1];
    expect(seen.value).toEqual({
      openedAt: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
      seen: { __type: 'Set', value: ['tea'] },
    });
    expect(seen.action).toEqual({
      type: 'session/seen',
      payload: 'tea',
      meta: { onDone: { __type: 'Function', value: 'done' } },
    });
  });

  it('lets an error a reducer throws reach the app as without it, and reports nothing for it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = reduxReporter({ identify: 'Shop' });
    reporters.push(reporter);
    const brokenSlice = createSlice({
      name: 'broken',
      initialState: 0,
      reducers: {
        broke() {
          throw new Error('This slice cannot take that');
        },
      },
    });
    const store = configureStore({
      reducer: brokenSlice.reducer,
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });

    expect(() => store.dispatch(brokenSlice.actions.broke())).toThrow(
      'This slice cannot take that',
    );
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
  });
});
