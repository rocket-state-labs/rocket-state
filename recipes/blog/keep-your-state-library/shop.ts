// shop.ts: the shop's Redux Toolkit store, as it was before this article. It reports under the
// label "Shop".
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[], total: 0 },
  reducers: {
    added(state, action: PayloadAction<{ id: string; price: number }>) {
      state.items.push(action.payload.id);
      state.total += action.payload.price;
    },
  },
});

const session = createSlice({
  name: 'session',
  initialState: { user: null as string | null, accessToken: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<{ user: string; accessToken: string }>) {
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
