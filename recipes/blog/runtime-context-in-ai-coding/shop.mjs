// shop.mjs: a small shop on Redux Toolkit. The page opens, restores what the last visit saved,
// and then waits for a click.
import { configureStore } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cart, session } from './cart-slice.mjs';

// #region store
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

export const store = configureStore({
  reducer: { cart: cart.reducer, session: session.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
// #endregion store

// A second piece of the app's memory. Nothing connects it, so nothing reports it.
export const visitLog = { visits: 3, lastPage: '/cart', referrer: 'newsletter' };

// What the last visit saved in the browser, as a hypothetical stand-in for localStorage.
const saved = process.env.SAVED_COUPON === 'none' ? null : { code: 'ORBIT10', percentOff: 10 };

store.dispatch(session.actions.signedIn({ user: 'ada', accessToken: 'synthetic-token-123' }));
if (saved !== null) store.dispatch(cart.actions.couponRestored(saved));

/** The user clicks "Add a fuel cell", and the page shows the total. */
export function clickAddFuelCell() {
  store.dispatch(cart.actions.added({ id: 'fuel-cell', price: 40 }));
  console.log(`screen: total ${store.getState().cart.total}`);
}
