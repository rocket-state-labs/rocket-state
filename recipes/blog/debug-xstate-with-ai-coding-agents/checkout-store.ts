// checkout-store.ts: the same checkout as an XState Store store: a context, and one function per
// event type. There are no states and no guards: "refusing" is returning the context as it was.
import { createStore } from '@xstate/store';

export const checkoutStore = createStore({
  context: { items: [] as string[], total: 0, orderStatus: 'cart' },
  on: {
    add: (context, event: { item: string; price: number }) => ({
      ...context,
      items: [...context.items, event.item],
      total: context.total + event.price,
    }),
    checkout: (context) => ({ ...context, orderStatus: 'pending' }),
    // #region guard
    paymentSucceeded: (context, event: { amountPaid: number }) =>
      event.amountPaid === context.total ? { ...context, orderStatus: 'confirmed' } : context,
    // #endregion guard
  },
});
