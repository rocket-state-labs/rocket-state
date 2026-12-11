import { assign, createMachine, sendParent } from 'xstate';
import { sentEvents, type SentRequest } from './helpers/mcpRequests';

/** What the tests read of each report: its action, its origin and the value it carried. */
export interface Report {
  action: unknown;
  origin: unknown;
  value: Record<string, unknown>;
}

/** Every report the requests carried, in order, read as an agent would. */
export function reportsOf(requests: ReadonlyArray<SentRequest>): Report[] {
  return sentEvents(requests).map((event) => ({
    action: event.action,
    origin: event.origin,
    value: event.value as Record<string, unknown>,
  }));
}

/** The actions of the reports, `undefined` for the report made as a label connects. */
export function actionsOf(requests: ReadonlyArray<SentRequest>): unknown[] {
  return reportsOf(requests).map((report) => report.action);
}

/** For each event the requests carried, whether it was the end of its label. */
export function endingsOf(requests: ReadonlyArray<SentRequest>): boolean[] {
  return sentEvents(requests).map((event) => 'ended' in event);
}

/** The first report whose action has the type `eventType`. */
export function findReport(
  requests: ReadonlyArray<SentRequest>,
  eventType: string,
): Report | undefined {
  return reportsOf(requests).find(
    (report) => (report.action as { type?: unknown } | undefined)?.type === eventType,
  );
}

/** Lets promises settle and timers of `milliseconds` fire. */
export const waitFor = (milliseconds = 0): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** A child that tells its parent when its form is valid. */
export const paymentForm = createMachine({
  id: 'paymentForm',
  initial: 'editing',
  context: { card: '' },
  states: {
    editing: {
      on: {
        TYPE: { actions: assign({ card: ({ event }) => String(event['card']) }) },
        VALIDATE: { target: 'valid', actions: sendParent({ type: 'FORM_OK' }) },
      },
    },
    valid: {},
  },
});

/**
 * A checkout whose `SUBMIT` a guard refuses while the cart holds one item, with a form
 * spawned into its context.
 */
export const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'cart',
  context: ({ spawn }) => ({ items: 1, form: spawn(paymentForm, { id: 'paymentForm' }) }),
  states: {
    cart: {
      tags: ['shopping'],
      on: {
        ADD: { actions: assign({ items: ({ context }) => context.items + 1 }) },
        SUBMIT: { guard: ({ context }) => context.items > 1, target: 'review' },
        FORM_OK: { target: 'review' },
      },
    },
    review: {},
  },
});
