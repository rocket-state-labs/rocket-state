// #region file
// app.mjs: the checkout, a "screen" that prints what the customer sees, and a customer who clicks.
import { fileURLToPath } from 'node:url';
import { rocketStateMcp } from 'rocket-state/adapters';
import { createCheckout } from './checkout.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

// The shipping service answers after a delay. The delays are fixed so that every run has the
// same order: the quote for SLOW_QUOTE_FOR items is the slow one (900 ms), the other takes 300 ms.
const slowQuote = Number(process.env.SLOW_QUOTE_FOR ?? 1);
const COST = { 1: 5, 2: 9 };
const fetchShippingQuote = (count) =>
  new Promise((resolve) =>
    setTimeout(() => resolve({ count, cost: COST[count] }), count === slowQuote ? 900 : 300),
  );

export const checkout = createCheckout({ fetchShippingQuote });
const { cart, ui, total } = checkout;

const screen = () =>
  `screen: ${cart.getState().items.length} item(s), shipping ${ui.getState().shipping?.cost ?? '-'}, total ${total()}`;
cart.subscribe(() => console.log(screen()));
ui.subscribe(() => console.log(screen()));

// #region customer
// The customer: adds a fuel cell, adds an antenna 200 ms later, presses "Review order" at 850 ms.
export function customerClicks() {
  cart.getState().add('fuel-cell');
  setTimeout(() => cart.getState().add('antenna'), 200);
  setTimeout(() => ui.getState().goTo('review'), 850);
}
// #endregion customer

// Run on its own, the customer waits 3 s (time for an agent to call `status`), then clicks.
if (process.argv[1] === fileURLToPath(import.meta.url)) setTimeout(customerClicks, 3000);
// #endregion file
