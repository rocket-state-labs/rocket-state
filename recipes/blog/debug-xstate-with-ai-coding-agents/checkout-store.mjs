// checkout-store.mjs: the same checkout as an XState Store store: a context, and one function per
// event type. There are no states and no guards: "refusing" is returning the context as it was.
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
    // #region guard
    paymentSucceeded: (context, /** @type {{ amountPaid: number }} */ event) =>
      event.amountPaid === context.total ? { ...context, orderStatus: 'confirmed' } : context,
    // #endregion guard
  },
});
