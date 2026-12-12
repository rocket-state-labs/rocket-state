// store.mjs: a Redux Toolkit cart, a heartbeat that keeps the timeline busy, and one bug: the
// coupon's discount is taken off twice (once by the reducer, once by a listener that recalculates).
import { configureStore, createListenerMiddleware, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: {
    items: /** @type {Array<{ id: string, price: number }>} */ ([]),
    coupon: '',
    total: 0,
  },
  reducers: {
    added(state, /** @type {{ payload: { id: string, price: number } }} */ action) {
      state.items.push(action.payload);
      state.total += action.payload.price;
    },
    // #region reducers
    couponApplied(state, /** @type {{ payload: string }} */ action) {
      state.coupon = action.payload;
      state.total = Math.round(state.total * 0.9);
    },
    totalsRecalculated(state) {
      // Recomputes from the total it already holds, so a coupon is taken off a second time
      state.total = Math.round(state.total * (state.coupon === '' ? 1 : 0.9));
    },
    // #endregion reducers
  },
});

const ui = createSlice({
  name: 'ui',
  initialState: { beats: 0 },
  reducers: {
    heartbeat(state) {
      state.beats += 1;
    },
  },
});

export const { added, couponApplied, totalsRecalculated } = cart.actions;
export const { heartbeat } = ui.actions;

// #region listener
// When couponApplied is dispatched, dispatch totalsRecalculated
const listeners = createListenerMiddleware();
listeners.startListening({
  actionCreator: couponApplied,
  effect: (_action, api) => {
    api.dispatch(totalsRecalculated());
  },
});
// #endregion listener

export const store = configureStore({
  reducer: { cart: cart.reducer, ui: ui.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware()
          .prepend(listeners.middleware)
          .concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware().prepend(listeners.middleware),
});
