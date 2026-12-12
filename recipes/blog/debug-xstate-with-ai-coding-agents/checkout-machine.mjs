// checkout-machine.mjs: a cart that moves to `pending` at checkout and waits for the payment
// provider to say the payment went through.
import { assign, setup } from 'xstate';

// #region machine
export const checkoutMachine = setup({
  guards: {
    // Only confirm an order that was paid in full
    paidInFull: ({ context, event }) => event.amountPaid === context.total,
  },
}).createMachine({
  id: 'checkout',
  initial: 'cart',
  context: { items: /** @type {string[]} */ ([]), total: 0 },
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
// #endregion machine
