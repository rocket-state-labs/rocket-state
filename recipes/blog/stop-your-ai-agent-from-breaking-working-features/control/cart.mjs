// #region file
// cart.mjs: the cart keeps its items and a running total, in cents.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

const COUPON_PERCENT_OFF = { ORBIT10: 10 };

function totalFor(items, coupon) {
  const subtotal = items.reduce((sum, item) => sum + item.priceCents, 0);
  const percentOff = COUPON_PERCENT_OFF[coupon] ?? 10;
  return Math.round((subtotal * (100 - percentOff)) / 100);
}

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      total: 0,
      coupon: null,
      add: (item) =>
        set(
          (cart) => {
            const items = [...cart.items, item];
            return { items, total: totalFor(items, cart.coupon) };
          },
          false,
          'cart/added',
        ),
      applyCoupon: (code) =>
        set(
          (cart) => ({ coupon: code, total: totalFor(cart.items, code) }),
          false,
          'coupon/applied',
        ),
      remove: (id) =>
        set(
          (cart) => {
            const index = cart.items.findIndex((item) => item.id === id);
            if (index === -1) return cart;
            return {
              items: cart.items.filter((_, position) => position !== index),
              total: cart.total - cart.items[index].priceCents,
            };
          },
          false,
          'cart/removed',
        ),
    })),
  ),
);
// #endregion file
