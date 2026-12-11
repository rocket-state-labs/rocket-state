import { describe, it, expect, afterEach, vi } from 'vitest';
import { createActor } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { xstateInspector, type XStateInspector } from '../src/adapters/xstate';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { actionsOf, checkoutMachine, endingsOf, reportsOf } from './adapters.xstate.helpers';

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createInspector(identify = 'Checkout'): XStateInspector {
  const inspect = xstateInspector({ identify });
  stops.push(() => inspect.stopReporting());
  return inspect;
}

function startCheckout(inspect: XStateInspector) {
  const checkout = createActor(checkoutMachine, { inspect }).start();
  stops.push(() => checkout.stop());
  return checkout;
}

describe('xstateInspector, handed to createActor', () => {
  it('reports the actor as it starts, then each event of its system', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout(createInspector());
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
      [undefined, expect.objectContaining({ items: 1 })],
      [{ type: 'ADD' }, expect.objectContaining({ items: 2 })],
    ]);
    expect(reportsOf(requests)[0].value).toMatchObject({
      children: { paymentForm: { value: 'editing' } },
    });
  });

  it('reports nothing while no session is on, and shows a later session the actor then', async () => {
    const requests = captureRequests();
    const checkout = startCheckout(createInspector());
    checkout.send({ type: 'ADD' });
    rocketStateMcp.enable();
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
      [undefined, expect.objectContaining({ items: 2 })],
      [{ type: 'ADD' }, expect.objectContaining({ items: 3 })],
    ]);
  });

  it('reports nothing for an actor made but never started', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createActor(checkoutMachine, { inspect: createInspector() });
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('follows the actor whose root it was last shown starting, under the same label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = createInspector();
    const first = startCheckout(inspect);
    first.stop();
    const second = startCheckout(inspect);
    second.send({ type: 'ADD' });
    first.send({ type: 'ADD' });
    await untilSent();

    const reports = reportsOf(requests);
    expect(reports.slice(-1)[0]).toMatchObject({
      action: { type: 'ADD' },
      value: { status: 'active', context: { items: 2 } },
    });
    expect(sentEvents(requests).every((event) => event.identify === 'Checkout')).toBe(true);
  });

  it('reports the actor of a second inspector made under a label in use, with a warning', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // (A label of its own: the warning is given once per label)
    startCheckout(createInspector('Two checkouts'));
    const second = startCheckout(createInspector('Two checkouts'));
    second.send({ type: 'SUBMIT' });
    await untilSent();

    expect(actionsOf(requests)).toEqual([undefined, undefined, { type: 'SUBMIT' }]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('ends the label when `stopReporting()` is called, and reads nothing after', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Checkout' });
    const checkout = startCheckout(inspect);
    inspect.stopReporting();
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(endingsOf(requests)).toEqual([false, true]);
  });
});
