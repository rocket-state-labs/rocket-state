import { describe, it, expect, afterEach, vi } from 'vitest';
import { assign, createActor, createMachine, fromPromise, raise, sendTo } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateActor } from '../src/adapters/xstate';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import {
  checkoutMachine,
  findReport,
  paymentForm,
  reportsOf,
  waitFor,
} from './adapters.xstate.helpers';

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** A payment that invokes a charge, which resolves or rejects as the test says. */
function createPayment(charge: () => Promise<string>, withOnError: boolean) {
  return createMachine({
    id: 'payment',
    initial: 'charging',
    states: {
      charging: {
        invoke: {
          id: 'charge',
          src: fromPromise(charge),
          onDone: 'paid',
          ...(withOnError ? { onError: 'declined' } : {}),
        },
      },
      paid: {},
      declined: {},
    },
  });
}

/** Starts an actor and reports it as `Payment`; an error it ends in is the test's to read. */
function startReported(machine: ReturnType<typeof createPayment>) {
  const payment = createActor(machine);
  // (The app's own observer of errors: without one, XState reports an error it ends in
  // as unhandled)
  payment.subscribe({ error: () => {} });
  payment.start();
  stops.push(() => payment.stop());
  stops.push(reportXStateActor(payment, { identify: 'Payment' }));
  return payment;
}

describe('reportXStateActor: children and the events between actors', () => {
  it('shows an invoked promise as a child, and the event its result sends the parent', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReported(createPayment(async () => 'ch_1', true));
    await waitFor();

    const [connected, done, resolved] = reportsOf(requests);
    expect(connected.value).toMatchObject({
      value: 'charging',
      handles: ['xstate.done.actor.charge', 'xstate.error.actor.charge'],
      children: { charge: { status: 'active', src: expect.stringContaining('xstate.invoke') } },
    });
    expect(done).toMatchObject({
      action: { type: 'xstate.done.actor.charge', output: 'ch_1' },
      origin: 'charge',
      value: { value: 'paid' },
    });
    expect(done.value).not.toHaveProperty('children');
    // (The promise's own last step is reported after its parent's, as XState processes it)
    expect(resolved).toMatchObject({
      action: { type: 'xstate.promise.resolve' },
      origin: 'charge',
    });
  });

  it('reports a promise that rejects, with the error its parent handles in `onError`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReported(createPayment(() => Promise.reject(new Error('card declined')), true));
    await waitFor();

    const failure = findReport(requests, 'xstate.error.actor.charge');
    expect(failure).toMatchObject({
      action: { error: { __type: 'Error', value: 'Error: card declined' } },
      origin: 'charge',
      value: { value: 'declined', status: 'active' },
    });
  });

  it('reports a parent that ends in error when no `onError` handles its child', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReported(createPayment(() => Promise.reject(new Error('card declined')), false));
    await waitFor();

    const failure = findReport(requests, 'xstate.error.actor.charge');
    expect(failure?.value).toMatchObject({
      status: 'error',
      error: { __type: 'Error', value: 'Error: card declined' },
    });
  });

  it('names the parent as the origin of what it sends a child with `sendTo`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = createActor(
      createMachine({
        id: 'checkout',
        invoke: { id: 'paymentForm', src: paymentForm },
        on: {
          PREFILL: {
            actions: sendTo('paymentForm', { type: 'TYPE', card: '4000' }),
          },
        },
      }),
    ).start();
    stops.push(() => checkout.stop());
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'PREFILL' });
    await untilSent();

    const typed = findReport(requests, 'TYPE');
    expect(typed?.origin).toBe(checkout.id);
    expect(typed?.value).toMatchObject({
      children: { paymentForm: { context: { card: '4000' } } },
    });
  });

  it('reports a delayed transition as the event XState sends the actor itself', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const toast = createActor(
      createMachine({
        id: 'toast',
        initial: 'shown',
        states: { shown: { after: { 5: 'hidden' } }, hidden: {} },
      }),
      { id: 'toast' },
    ).start();
    stops.push(() => toast.stop());
    stops.push(reportXStateActor(toast, { identify: 'Toast' }));
    await waitFor(20);

    expect(reportsOf(requests)[1]).toMatchObject({
      action: { type: 'xstate.after.5.toast.shown' },
      origin: 'toast',
      value: { value: 'hidden' },
    });
  });

  it('reports a chain of `always` transitions and raised events as the one event that started it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const wizard = createActor(
      createMachine({
        id: 'wizard',
        initial: 'idle',
        context: { steps: 0 },
        states: {
          idle: { on: { START: 'checking' } },
          checking: {
            entry: [assign({ steps: ({ context }) => context.steps + 1 }), raise({ type: 'NEXT' })],
            on: { NEXT: 'routing' },
          },
          routing: { always: { target: 'ready' } },
          ready: {},
        },
      }),
    ).start();
    stops.push(() => wizard.stop());
    stops.push(reportXStateActor(wizard, { identify: 'Wizard' }));
    wizard.send({ type: 'START' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.value])).toEqual([
      [undefined, 'idle'],
      [{ type: 'START' }, 'ready'],
    ]);
  });

  it('shows the children an actor already had when it was connected late', async () => {
    const requests = captureRequests();
    const checkout = createActor(checkoutMachine).start();
    stops.push(() => checkout.stop());
    checkout['getSnapshot']().children.paymentForm!.send({ type: 'TYPE', card: '5555' });
    rocketStateMcp.enable();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'ADD' });
    await untilSent();

    for (const report of reportsOf(requests)) {
      expect(report.value).toMatchObject({
        children: { paymentForm: { value: 'editing', context: { card: '5555' } } },
      });
    }
  });

  it('reports the snapshot a child sends its parent (`onSnapshot`) without the live snapshot', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = createActor(
      createMachine({
        id: 'checkout',
        invoke: { id: 'paymentForm', src: paymentForm, onSnapshot: { actions: [] } },
      }),
    ).start();
    stops.push(() => checkout.stop());
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout['getSnapshot']().children.paymentForm!.send({ type: 'TYPE', card: '1' });
    await untilSent();

    const synced = findReport(requests, 'xstate.snapshot.paymentForm');
    expect(synced).toMatchObject({
      action: { type: 'xstate.snapshot.paymentForm' },
      origin: 'paymentForm',
    });
    expect(synced?.action).not.toHaveProperty('snapshot');
  });
});
