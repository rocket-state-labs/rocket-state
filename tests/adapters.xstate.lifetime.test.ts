import { describe, it, expect, afterEach, vi } from 'vitest';
import { assign, createActor, createMachine } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import {
  reportXStateActor,
  type XStateActor,
  type XStateInspectionObserver,
} from '../src/adapters/xstate';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import {
  actionsOf,
  checkoutMachine,
  endingsOf,
  reportsOf,
  waitFor,
} from './adapters.xstate.helpers';
import { isXStateAtLeast } from './adapters.xstate.release';

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function startCheckout() {
  const checkout = createActor(checkoutMachine).start();
  stops.push(() => checkout.stop());
  return checkout;
}

/** A machine whose `BOOM` runs an action that throws. */
const fragileMachine = createMachine({
  id: 'fragile',
  context: { count: 0 },
  on: {
    INC: { actions: assign({ count: ({ context }) => context.count + 1 }) },
    BOOM: {
      actions: () => {
        throw new Error('action failed');
      },
    },
  },
});

describe('reportXStateActor: sessions and the end of a report', () => {
  it('does nothing while no session is on, and reads nothing of the actor', () => {
    const requests = captureRequests();
    const checkout = startCheckout();
    const readSnapshot = vi.spyOn(checkout, 'getSnapshot' as never);
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'ADD' });
    checkout.send({ type: 'SUBMIT' });

    expect(readSnapshot).not.toHaveBeenCalled();
    expect(requests).toEqual([]);
  });

  it('shows a session that starts later what the actor holds then, children included', async () => {
    const requests = captureRequests();
    const checkout = startCheckout();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'ADD' });
    checkout['getSnapshot']().children.paymentForm!.send({ type: 'TYPE', card: '42' });
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toMatchObject({
      Checkout: {
        context: { items: 2 },
        children: { paymentForm: { context: { card: '42' } } },
      },
    });
  });

  it('ends the label when its function is called, and reports nothing after', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    const stop = reportXStateActor(checkout, { identify: 'Checkout' });
    stop();
    stop();
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(endingsOf(requests)).toEqual([false, true]);
  });

  it.skipIf(!isXStateAtLeast('5.14.0'))(
    'removes its observer from the actor system when it ends (XState 5.14.0 and later)',
    () => {
      const checkout = startCheckout();
      const inspect = vi.spyOn(checkout.system, 'inspect');
      const stop = reportXStateActor(checkout, { identify: 'Checkout' });
      const subscription = inspect.mock.results[0].value as { unsubscribe: () => void };
      const unsubscribe = vi.spyOn(subscription, 'unsubscribe');
      stop();

      expect(inspect.mock.calls[0][0]).toEqual({ next: expect.any(Function) });
      expect(unsubscribe).toHaveBeenCalledOnce();
    },
  );

  it('leaves an observer that cannot be removed doing nothing (XState 5.0.0 to 5.13.x)', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    // (As those releases do: the observer is kept, and nothing is returned)
    const observers: XStateInspectionObserver[] = [];
    const actorOfOldRelease: XStateActor = {
      id: checkout.id,
      sessionId: checkout.sessionId,
      system: { inspect: (observer) => void observers.push(observer) },
    };
    Object.assign(actorOfOldRelease, { ['getSnapshot']: () => checkout['getSnapshot']() });
    checkout.system.inspect({ next: (inspectionEvent) => observers[0].next(inspectionEvent) });
    const stop = reportXStateActor(actorOfOldRelease, { identify: 'Checkout' });
    stop();
    checkout.send({ type: 'ADD' });
    await untilSent();

    expect(observers).toHaveLength(1);
    expect(endingsOf(requests)).toEqual([false, true]);
  });

  it('reports a second actor connected under a label in use, with a warning', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = startCheckout();
    const second = startCheckout();
    second.send({ type: 'ADD' });
    // (A label of its own: the warning is given once per label)
    stops.push(reportXStateActor(first, { identify: 'Two checkouts' }));
    stops.push(reportXStateActor(second, { identify: 'Two checkouts' }));
    second.send({ type: 'SUBMIT' });
    await untilSent();

    const [, connected, submitted] = reportsOf(requests);
    expect(connected.value.context).toMatchObject({ items: 2 });
    expect(submitted).toMatchObject({ action: { type: 'SUBMIT' }, value: { value: 'review' } });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('gives the label back to the first actor when it changes (the shared rule of labels)', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = startCheckout();
    const second = startCheckout();
    stops.push(reportXStateActor(first, { identify: 'Taken back' }));
    stops.push(reportXStateActor(second, { identify: 'Taken back' }));
    second.send({ type: 'ADD' });
    second.send({ type: 'ADD' });
    first.send({ type: 'ADD' });
    // (A session that starts now is told what the label's holder holds)
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    await untilSent();

    const stateOfLastSession = requests[requests.length - 1].batch.state as {
      'Taken back': { context: { items: number } };
    };
    expect(stateOfLastSession['Taken back'].context.items).toBe(2);
  });

  it('keeps reporting an actor that stopped, and an event sent to it as not processed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const checkout = createActor(checkoutMachine, { id: 'checkout' }).start();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.stop();
    checkout.send({ type: 'ADD' });
    await untilSent();

    // (Its child is stopped first)
    const [, childStopped, stopped, sentAfter] = reportsOf(requests);
    expect(childStopped).toMatchObject({
      action: { type: 'xstate.stop' },
      value: { status: 'active', children: { paymentForm: { status: 'stopped' } } },
    });
    expect(stopped).toMatchObject({
      action: { type: 'xstate.stop' },
      value: { status: 'stopped' },
    });
    expect(sentAfter).toMatchObject({
      action: { type: 'ADD', notProcessed: 'checkout is stopped' },
      value: { status: 'stopped', context: { items: 1 } },
    });
  });

  it('reports an action that threw with the event that ran it, once that event is processed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const fragile = createActor(fragileMachine, { id: 'fragile' });
    fragile.subscribe({ error: () => {} });
    fragile.start();
    stops.push(reportXStateActor(fragile, { identify: 'Fragile' }));
    fragile.send({ type: 'INC' });
    fragile.send({ type: 'BOOM' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.status])).toEqual([
      [undefined, 'active'],
      [{ type: 'INC' }, 'active'],
      [{ type: 'BOOM' }, 'error'],
    ]);
    expect(reportsOf(requests)[2].value.error).toEqual({
      __type: 'Error',
      value: 'Error: action failed',
    });
  });

  it('reports the error before an event sent after it, which is not processed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fragile = createActor(fragileMachine, { id: 'fragile' });
    fragile.subscribe({ error: () => {} });
    fragile.start();
    stops.push(reportXStateActor(fragile, { identify: 'Fragile' }));
    fragile.send({ type: 'BOOM' });
    fragile.send({ type: 'INC' });
    await waitFor();

    expect(actionsOf(requests)).toEqual([
      undefined,
      { type: 'BOOM' },
      { type: 'INC', notProcessed: 'fragile is error' },
    ]);
  });

  it('reports an actor that cannot be inspected as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    const uninspectable = Object.assign(Object.create(checkout) as XStateActor, {
      system: {},
    });
    stops.push(reportXStateActor(uninspectable, { identify: 'Checkout' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['xstate/Checkout']);
  });
});
