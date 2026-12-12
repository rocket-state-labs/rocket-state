// checkout-machine.ts: a cart that moves to `pending` at checkout and waits for the payment
// provider to say the payment went through.
import { assertEvent, assign, setup } from 'xstate';

export interface Checkout {
  items: string[];
  total: number;
}

export type CheckoutEvent =
  | { type: 'ADD'; item: string; price: number }
  | { type: 'CHECKOUT' }
  | { type: 'PAYMENT_SUCCEEDED'; amountPaid: number; paymentId?: string }
  | { type: 'PAYMENT_FAILED' };

// #region machine
export const checkoutMachine = setup({
  types: { context: {} as Checkout, events: {} as CheckoutEvent },
  guards: {
    // Only confirm an order that was paid in full
    paidInFull: ({ context, event }) => {
      assertEvent(event, 'PAYMENT_SUCCEEDED');
      return event.amountPaid === context.total;
    },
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
// #endregion machine
