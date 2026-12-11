import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  configureStore,
  createSlice,
  prepareAutoBatched,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { configureStoreOnAnyToolkit, isToolkitAtLeast } from './adapters.reduxToolkitVersion';

interface CartState {
  items: Array<{ id: number; qty: number }>;
}

const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] } as CartState,
  reducers: {
    added(cart, action: PayloadAction<number>) {
      cart.items.push({ id: action.payload, qty: 1 });
    },
    cleared(cart) {
      cart.items = [];
    },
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
  return configureStoreOnAnyToolkit({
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
      Shop: { cart: { items: [] }, user: { name: 'Ada' } },
    });
  });

  it('reports an action a store listener dispatches after the action that woke the listener, each with the state it left', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    store.subscribe(() => {
      if (store.getState().user.name === 'Ada' && store.getState().cart.items.length === 1) {
        store.dispatch(userSlice.actions.renamed('Grace'));
      }
    });
    store.dispatch(cartSlice.actions.added(7));
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.action, event.value])).toEqual([
      [undefined, { cart: { items: [] }, user: { name: 'Ada' } }],
      [
        { type: 'cart/added', payload: 7 },
        { cart: { items: [{ id: 7, qty: 1 }] }, user: { name: 'Ada' } },
      ],
      [
        { type: 'user/renamed', payload: 'Grace' },
        { cart: { items: [{ id: 7, qty: 1 }] }, user: { name: 'Grace' } },
      ],
    ]);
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
      cart: { items: [{ id: 7, qty: 1 }] },
      user: { name: 'Ada' },
    });
    expect(renamed.action).toEqual({ type: 'user/renamed', payload: 'Grace' });
  });

  it("trips neither of Toolkit's serializability and immutability checks", async () => {
    captureRequests();
    rocketStateMcp.enable();
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = createShopStore();
    store.dispatch(cartSlice.actions.added(7));
    store.dispatch(cartSlice.actions.cleared());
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
    const store = configureStoreOnAnyToolkit({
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

  it("never reports sameObject for an update a slice's reducer writes in place: Immer makes a new state", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    store.dispatch(cartSlice.actions.added(7));
    store.dispatch(userSlice.actions.renamed('Grace'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.sameObject)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('reports an action no slice handles with sameObject, as one that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShopStore();
    store.dispatch({ type: 'shop/looked' });
    await untilSent();

    expect(sentEvents(requests)[1].sameObject).toBe(true);
  });

  it('lets an error a slice reducer throws reach the app as without it, and reports the action as failed', async () => {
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
    const store = configureStoreOnAnyToolkit({
      reducer: brokenSlice.reducer,
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });

    expect(() => store.dispatch(brokenSlice.actions.broke())).toThrow(
      'This slice cannot take that',
    );
    await untilSent();
    const [, failed] = sentEvents(requests);
    expect(failed).toMatchObject({
      action: { type: 'broken/broke' },
      error: 'Error: This slice cannot take that',
    });
    expect(failed).not.toHaveProperty('value');
  });
});

describe.skipIf(!isToolkitAtLeast(2, 0))(
  "reduxReporter, and the `autoBatchEnhancer` of Toolkit 2's `configureStore`",
  () => {
    it('reports each auto-batched action with the state it left: the reporter is not a listener', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const counterSlice = createSlice({
        name: 'counter',
        initialState: 0,
        reducers: {
          increased: { reducer: (count) => count + 1, prepare: prepareAutoBatched<void>() },
        },
      });
      const reporter = reduxReporter({ identify: 'Counter' });
      reporters.push(reporter);
      const store = configureStore({
        reducer: counterSlice.reducer,
        middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
      });
      store.dispatch(counterSlice.actions.increased());
      store.dispatch(counterSlice.actions.increased());
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1, 2]);
    });
  },
);
