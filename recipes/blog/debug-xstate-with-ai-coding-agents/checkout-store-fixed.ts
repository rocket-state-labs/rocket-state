// checkout-store-fixed.ts: the same store, comparing cents with cents.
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
    paymentSucceeded: (context, event: { amountPaid: number }) =>
      event.amountPaid === Math.round(context.total * 100)
        ? { ...context, orderStatus: 'confirmed' }
        : context,
  },
});
