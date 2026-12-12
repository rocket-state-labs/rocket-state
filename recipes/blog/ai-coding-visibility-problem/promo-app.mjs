// #region file
// promo-app.mjs: every write is reported correctly; whether the number is right is a question of reasoning.
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

// #region rule
// The written rule: "10% off, and 5 off the price, in that order: take 5 off first, then 10%."
const cart = createSlice({
  name: 'cart',
  initialState: { total: 40 },
  reducers: {
    promoApplied(state) {
      state.total = state.total * 0.9 - 5;
    },
  },
});
// #endregion rule

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
store.dispatch(cart.actions.promoApplied());
// #endregion file
