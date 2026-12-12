// checkout-machine-fixed.ts: the same machine, with the guard comparing cents with cents.
import { assertEvent, assign, setup } from 'xstate';

import type { Checkout, CheckoutEvent } from './checkout-machine.ts';

export const checkoutMachine = setup({
  types: { context: {} as Checkout, events: {} as CheckoutEvent },
  guards: {
    // Only confirm an order that was paid in full
    // #region fix
    paidInFull: ({ context, event }) => {
      assertEvent(event, 'PAYMENT_SUCCEEDED');
      return event.amountPaid === Math.round(context.total * 100);
    },
    // #endregion fix
  },
}).createMachine({
  id: 'checkout',
  initial: 'cart',
  context: { items: [], total: 0 },
  states: {
    cart: {
      on: {
        ADD: {
          actions: assign({
            items: ({ context, event }) => [...context.items, event.item],
            total: ({ context, event }) => context.total + event.price,
          }),
        },
        CHECKOUT: 'pending',
      },
    },
    pending: {
      on: {
        PAYMENT_SUCCEEDED: { guard: 'paidInFull', target: 'confirmed' },
        PAYMENT_FAILED: 'cart',
      },
    },
    confirmed: { type: 'final' },
  },
});
