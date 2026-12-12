// shop-pods.mjs: the same checkout on Rocket State's own engine. The summary is a computed pod:
// it is worked out from the cart and the gift-wrap choice, so there is no copy of it to forget.
import { pod, satellite, origin } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { orderSummary } from './order-summary.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

/** @type {Array<{ id: string; price: number; quantity: number }>} */
const noItems = [];

// #region pods
export const cart$ = pod(noItems, { identify: 'Cart' });
export const giftWrap$ = pod(false, { identify: 'Gift wrap' });
export const summary$ = pod(() => orderSummary(cart$.get(), giftWrap$.get()), {
  identify: 'Summary',
});

// The checkout panel: a satellite re-runs when the pods it read change.
/** @type {number[]} */
export const panelLog = [];
satellite(
  () => {
    panelLog.push(summary$.get().total);
  },
  { identify: 'Checkout panel' },
);

export const add = (id, price) => cart$.push({ id, price, quantity: 1 }, origin('AddButton'));
export const setGiftWrap = (on) => giftWrap$.set(on, origin('GiftWrapToggle'));
export const setQuantity = (index, quantity) =>
  cart$[index].quantity.set(quantity, origin('QuantityStepper'));
// #endregion pods
