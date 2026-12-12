// checkout-machine-fixed.mjs: the same machine, with the guard comparing cents with cents.
import { assign, setup } from 'xstate';

export const checkoutMachine = setup({
  guards: {
    // Only confirm an order that was paid in full
    // #region fix
    paidInFull: ({ context, event }) => event.amountPaid === Math.round(context.total * 100),
    // #endregion fix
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
