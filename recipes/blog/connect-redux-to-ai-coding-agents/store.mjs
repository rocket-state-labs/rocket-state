// store.mjs: a Redux Toolkit cart, reported as "Shop" in development only.
// #region store
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: /** @type {Array<{ id: string, price: number }>} */ ([]), total: 0 },
  reducers: {
    added(state, action) {
      state.items.push(action.payload);
      state.total += action.payload.price;
    },
  },
});

export const { added } = cart.actions;

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});
// #endregion store
