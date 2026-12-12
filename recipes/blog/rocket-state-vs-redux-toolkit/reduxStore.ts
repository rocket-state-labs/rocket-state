// A. The Redux Toolkit store, with the reporter last and the derived count as a selector.
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartSlice } from './cartSlice.ts';

type CartRoot = { cart: ReturnType<typeof cartSlice.reducer> };

// #region selector
// The derived count: a selector, as a Redux app writes it.
export const selectItemCount = (state: CartRoot) => state.cart.items.length;
// #endregion selector

export const store = configureStore({
  reducer: { cart: cartSlice.reducer },
  // #region reporter
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(
          // `selectors` reports each result under a second label, "Shop selectors"
          reduxReporter({ identify: 'Shop', selectors: { itemCount: selectItemCount } }),
        )
      : getDefaultMiddleware(),
  // #endregion reporter
});
