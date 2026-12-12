// store-fixed.ts: store.ts with the fix: the recalculation starts from the items, so the
// coupon's discount is taken off once, whatever recalculates it.
import {
  configureStore,
  createListenerMiddleware,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: {
    items: [] as Array<{ id: string; price: number }>,
    coupon: '',
    total: 0,
  },
  reducers: {
    added(state, action: PayloadAction<{ id: string; price: number }>) {
      state.items.push(action.payload);
      state.total += action.payload.price;
    },
    couponApplied(state, action) {
      state.coupon = action.payload;
      state.total = Math.round(state.total * 0.9);
    },
    // #region fix
    totalsRecalculated(state) {
      // Recomputes from the items, so a coupon is taken off once
      const sum = state.items.reduce((total, item) => total + item.price, 0);
      state.total = Math.round(sum * (state.coupon === '' ? 1 : 0.9));
    },
    // #endregion fix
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

// When couponApplied is dispatched, dispatch totalsRecalculated
const listeners = createListenerMiddleware();
listeners.startListening({
  actionCreator: couponApplied,
  effect: (_action, api) => {
    api.dispatch(totalsRecalculated());
  },
});

export const store = configureStore({
  reducer: { cart: cart.reducer, ui: ui.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware()
          .prepend(listeners.middleware)
          .concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware().prepend(listeners.middleware),
});
