// two-stores.mjs: the same store made twice under one label, as hot reload, React's StrictMode
// or a store per request can make it.
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

const cart = createSlice({
  name: 'cart',
  initialState: { items: /** @type {string[]} */ ([]) },
  reducers: {},
});

export const copies = [0, 1].map(() =>
  configureStore({
    reducer: { cart: cart.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
  }),
);
