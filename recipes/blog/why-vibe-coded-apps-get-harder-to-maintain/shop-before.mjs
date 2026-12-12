// shop-before.mjs: a checkout that grew one prompt at a time.
// Prompt 1 made the cart. Prompt 2 added a checkout panel with a total.
// Prompt 3 added gift wrap. Prompt 4 added quantities.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

const SHIPPING = 700; // cents
const GIFT_WRAP = 350; // cents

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

  // #region copies
  const checkout = createStore()(
    devtools(
      zustandReporter({ identify: 'Checkout' })((set) => ({
        giftWrap: false,
        subtotal: 0,
        shipping: 0,
        total: 0,
        setGiftWrap: (giftWrap) =>
          set(
            (checkout) => ({
              giftWrap,
              total: checkout.subtotal + checkout.shipping + (giftWrap ? GIFT_WRAP : 0),
            }),
            false,
            'checkout/giftWrapSet',
          ),
      })),
    ),
  );

  // Written for prompt 2: a listener, a function that runs whenever the cart changes,
  // keeps the checkout panel's numbers in step with the cart.
  cart.subscribe((cartNow, cartBefore) => {
    if (cartNow.items.length === cartBefore.items.length) return; // only runs when the count changes
    const subtotal = cartNow.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    checkout.setState(
      (checkout) => ({
        subtotal,
        shipping: SHIPPING,
        total: subtotal + SHIPPING + (checkout.giftWrap ? GIFT_WRAP : 0),
      }),
      false,
      'checkout/synced',
    );
  });
  // #endregion copies

  return { cart, checkout };
}

// What the checkout panel shows.
export const totalShown = (shop) => shop.checkout.getState().total;
