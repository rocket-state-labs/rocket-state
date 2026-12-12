// #region file
// order-summary.mjs: the one place that knows how a total is made. A pure function: the same
// inputs always give the same answer, and it touches no store.
export const SHIPPING = 700; // cents
export const GIFT_WRAP = 350; // cents

export function orderSummary(items, giftWrap) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = items.length > 0 ? SHIPPING : 0;
  const wrapping = items.length > 0 && giftWrap ? GIFT_WRAP : 0;
  return { subtotal, shipping, wrapping, total: subtotal + shipping + wrapping };
}
// #endregion file
