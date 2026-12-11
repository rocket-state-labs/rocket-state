import { describe, it, expect, afterEach, vi } from 'vitest';
import { createActor } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateActor, xstateInspector } from '../src/adapters/xstate';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import { actionsOf, checkoutMachine, reportsOf } from './adapters.xstate.helpers';

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function startCheckout() {
  const checkout = createActor(checkoutMachine).start();
  stops.push(() => checkout.stop());
  return checkout;
}

describe('the options of reportXStateActor and xstateInspector', () => {
  it('shows what `select` returns, given the plain state', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(
      reportXStateActor(checkout, {
        identify: 'Checkout',
        select: (state) => ({
          value: state.value,
          items: (state.context as { items: number }).items,
        }),
      }),
    );
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(reportsOf(requests).map((report) => report.value)).toEqual([
      { value: 'cart', items: 1 },
      { value: 'cart', items: 2 },
    ]);
  });

  it('makes no report that `select` throws for, and never throws into `send()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(
      reportXStateActor(checkout, {
        identify: 'Checkout',
        select: (state) => {
          if ((state.context as { items: number }).items > 1) {
            throw new Error('not this one');
          }
          return state.context;
        },
      }),
    );
    checkout.send({ type: 'ADD' });
    checkout.send({ type: 'SUBMIT' });
    await untilSent();

    expect(checkout['getSnapshot']().value).toBe('review');
    expect(actionsOf(requests)).toEqual([undefined]);
  });

  it('reports a change an ignored event made without the event', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(
      reportXStateActor(checkout, {
        identify: 'Checkout',
        ignoreEvent: (event) => event.type === 'ADD',
      }),
    );
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
      [undefined, expect.objectContaining({ items: 1 })],
      [undefined, expect.objectContaining({ items: 2 })],
    ]);
  });

  it('still names the sender of an ignored event that changed something', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(
      reportXStateActor(checkout, {
        identify: 'Checkout',
        ignoreEvent: (event) => event.type === 'FORM_OK',
      }),
    );
    checkout['getSnapshot']().children.paymentForm!.send({ type: 'VALIDATE' });
    await untilSent();

    expect(reportsOf(requests)[1]).toMatchObject({
      action: undefined,
      origin: 'paymentForm',
      value: { value: 'review' },
    });
  });

  it('does not report an ignored event that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(
      reportXStateActor(checkout, {
        identify: 'Checkout',
        ignoreEvent: (event) => event.type === 'POINTER_MOVE',
      }),
    );
    checkout.send({ type: 'POINTER_MOVE' } as never);
    checkout.send({ type: 'SUBMIT' });
    await untilSent();

    expect(actionsOf(requests)).toEqual([undefined, { type: 'SUBMIT' }]);
  });

  it('names an event that `ignoreEvent` throws for, and never throws into `send()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({
      identify: 'Checkout',
      ignoreEvent: () => {
        throw new Error('cannot tell');
      },
    });
    stops.push(() => inspect.stopReporting());
    const checkout = createActor(checkoutMachine, { inspect }).start();
    stops.push(() => checkout.stop());
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(actionsOf(requests)).toEqual([undefined, { type: 'ADD' }]);
  });
});
