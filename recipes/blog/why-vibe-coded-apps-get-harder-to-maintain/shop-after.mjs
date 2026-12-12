// shop-after.mjs: the same checkout. The cart owns the items, the checkout owns the gift-wrap
// choice, and the total is worked out from them every time it is read, never stored.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import { orderSummary } from './order-summary.mjs';

export function createShop() {
  const cart = createStore()(
    devtools(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (id, price) =>
          set(
            (cart) => ({ items: [...cart.items, { id, price, quantity: 1 }] }),
            false,
            'cart/add',
          ),
        setQuantity: (id, quantity) =>
          set(
            (cart) => ({
              items: cart.items.map((item) => (item.id === id ? { ...item, quantity } : item)),
            }),
            false,
            'cart/quantitySet',
          ),
      })),
    ),
  );

  // #region owned
  const checkout = createStore()(
    devtools(
      zustandReporter({ identify: 'Checkout' })((set) => ({
        giftWrap: false,
        setGiftWrap: (giftWrap) => set({ giftWrap }, false, 'checkout/giftWrapSet'),
      })),
    ),
  );
  // #endregion owned

  return { cart, checkout };
}

// What the checkout panel shows.
// #region derived
export const summaryOf = (shop) =>
  orderSummary(shop.cart.getState().items, shop.checkout.getState().giftWrap);
export const totalShown = (shop) => summaryOf(shop).total;
// #endregion derived
