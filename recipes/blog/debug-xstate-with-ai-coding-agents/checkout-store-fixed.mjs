// checkout-store-fixed.mjs: the same store, comparing cents with cents.
import { createStore } from '@xstate/store';

export const checkoutStore = createStore({
  context: { items: /** @type {string[]} */ ([]), total: 0, orderStatus: 'cart' },
  on: {
    add: (context, /** @type {{ item: string, price: number }} */ event) => ({
      ...context,
      items: [...context.items, event.item],
      total: context.total + event.price,
    }),
    checkout: (context) => ({ ...context, orderStatus: 'pending' }),
    paymentSucceeded: (context, /** @type {{ amountPaid: number }} */ event) =>
      event.amountPaid === Math.round(context.total * 100)
        ? { ...context, orderStatus: 'confirmed' }
        : context,
  },
});
