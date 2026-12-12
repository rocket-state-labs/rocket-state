// cart-slice.mjs: the cart's reducers. Nothing here knows about Rocket State.
import { createSlice } from '@reduxjs/toolkit';

// #region total
// The total of a cart: the prices added up, less the percentage the coupon takes off.
export function totalOf(items, percentOff) {
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  return (subtotal * (100 - percentOff)) / 100;
}
// #endregion total

/** @typedef {{ items: Array<{ id: string, price: number }>, coupon: string | null, percentOff: number, total: number }} Cart */

export const cart = createSlice({
  name: 'cart',
  // #region reducers
  initialState: /** @type {Cart} */ ({ items: [], coupon: null, percentOff: 0, total: 0 }),
  reducers: {
    // A coupon saved by an earlier visit is put back when the page opens.
    couponRestored(state, action) {
      state.coupon = action.payload.code;
      state.percentOff = action.payload.percentOff;
    },
    added(state, action) {
      state.items.push({ id: action.payload.id, price: action.payload.price });
      state.total = totalOf(state.items, state.percentOff);
    },
  },
  // #endregion reducers
});

export const session = createSlice({
  name: 'session',
  initialState: { user: null, accessToken: null },
  reducers: {
    signedIn(state, action) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
    },
  },
});
