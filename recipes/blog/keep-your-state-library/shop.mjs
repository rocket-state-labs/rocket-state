// shop.mjs: the shop's Redux Toolkit store, as it was before this article. It reports under the
// label "Shop".
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: /** @type {string[]} */ ([]), total: 0 },
  reducers: {
    added(state, action) {
      state.items.push(action.payload.id);
      state.total += action.payload.price;
    },
  },
});

const session = createSlice({
  name: 'session',
  initialState: {
    user: /** @type {string | null} */ (null),
    accessToken: /** @type {string | null} */ (null),
  },
  reducers: {
    signedIn(state, action) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
    },
  },
});

export const cartAdded = cart.actions.added;
export const signedIn = session.actions.signedIn;

export const shop = configureStore({
  reducer: { cart: cart.reducer, session: session.reducer },
  // #region reporter
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
  // #endregion reporter
});
