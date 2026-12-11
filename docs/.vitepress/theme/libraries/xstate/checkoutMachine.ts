/**
 * The machine of XState's live stage: a checkout whose cart takes items, whose `CHECKOUT` a
 * guard refuses while the cart is empty, whose payment invokes a charge (a promise, a child
 * actor) that a card ending in 0002 makes fail, and which goes back to the cart on its own a
 * moment after a card is declined. `paid` is final: the actor is then `done`, and an event sent
 * to it is not processed.
 *
 * The stage's worker runs it, the setup page shows it, and the drawing of it
 * (`checkoutChart.ts`) is held to it by `tests/docs.xstateStage.test.ts`: keep the three alike.
 */
import { assign, fromPromise, setup } from 'xstate';

interface ChargeInput {
  card: string;
  paymentToken: string;
  amount: number;
}

export const checkoutMachine = setup({
  types: {} as {
    context: {
      items: string[];
      total: number;
      card: string | null;
      paymentToken: string | null;
      receipt: string | null;
    };
    events:
      | { type: 'ADD'; item: string; price: number }
      | { type: 'CLEAR' }
      | { type: 'CHECKOUT'; card: string; paymentToken: string }
      | { type: 'CANCEL' };
  },
  actors: {
    charge: fromPromise(async ({ input }: { input: ChargeInput }) => {
      // (Slow enough to watch the payment under way)
      await new Promise((resolve) => setTimeout(resolve, 1200));
      if (input.card.endsWith('0002')) {
        throw new Error('card declined');
      }
      return { receipt: `rc_${input.amount}` };
    }),
  },
  guards: {
    hasItems: ({ context }) => context.items.length > 0,
  },
}).createMachine({
  id: 'checkout',
  context: { items: [], total: 0, card: null, paymentToken: null, receipt: null },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: {
          actions: assign({
            items: ({ context, event }) => [...context.items, event.item],
            total: ({ context, event }) => context.total + event.price,
          }),
        },
        CLEAR: { actions: assign({ items: [], total: 0 }) },
        CHECKOUT: {
          guard: 'hasItems',
          target: 'payment',
          actions: assign({
            card: ({ event }) => event.card,
            paymentToken: ({ event }) => event.paymentToken,
          }),
        },
      },
    },
    payment: {
      tags: ['busy'],
      invoke: {
        id: 'charge',
        src: 'charge',
        input: ({ context }) => ({
          card: context.card ?? '',
          paymentToken: context.paymentToken ?? '',
          amount: context.total,
        }),
        onDone: {
          target: 'paid',
          actions: assign({ receipt: ({ event }) => event.output.receipt }),
        },
        onError: 'declined',
      },
      on: { CANCEL: 'cart' },
    },
    declined: {
      after: { 3000: 'cart' },
    },
    paid: { type: 'final' },
  },
});
