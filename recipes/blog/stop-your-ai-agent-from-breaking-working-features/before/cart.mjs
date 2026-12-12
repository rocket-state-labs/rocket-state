// #region file
// cart.mjs: the cart keeps its items and a running total, in cents.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      total: 0,
      add: (item) =>
        set(
          (cart) => ({ items: [...cart.items, item], total: cart.total + item.priceCents }),
          false,
          'cart/added',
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
