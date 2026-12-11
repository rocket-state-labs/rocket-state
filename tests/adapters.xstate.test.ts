import { describe, it, expect, afterEach, vi } from 'vitest';
import { assign, createActor, createMachine, fromPromise } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateActor } from '../src/adapters/xstate';
import { captureRequests, eventTypes, untilSent } from './helpers/mcpRequests';
import { actionsOf, checkoutMachine, reportsOf } from './adapters.xstate.helpers';

/** What every test connected, ended in `afterEach`. */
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

describe('reportXStateActor: what the agent is shown', () => {
  it('reports the actor as plain data as it is connected, with its children by their ids', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    stops.push(reportXStateActor(startCheckout(), { identify: 'Checkout' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['xstate/Checkout']);
    expect(requests[0].batch.state).toEqual({
      Checkout: {
        value: 'cart',
        status: 'active',
        tags: ['shopping'],
        handles: ['ADD', 'SUBMIT', 'FORM_OK'],
        // (A spawned actor kept in context is written as XState writes it, by its id)
        context: { items: 1, form: { xstate$$type: 1, id: 'paymentForm' } },
        children: {
          paymentForm: {
            value: 'editing',
            status: 'active',
            handles: ['TYPE', 'VALIDATE'],
            context: { card: '' },
          },
        },
      },
    });
  });

  it('shows an actor that is not a machine by the fields its snapshot has', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let resolveLoad: (data: string) => void = () => {};
    const loader = createActor(
      fromPromise(() => new Promise<string>((resolve) => (resolveLoad = resolve))),
      { input: { id: 7 } },
    ).start();
    stops.push(reportXStateActor(loader, { identify: 'Loader' }));
    resolveLoad('loaded');
    await untilSent();

    expect(reportsOf(requests).map((report) => report.value)).toEqual([
      { status: 'active', input: { id: 7 } },
      { status: 'done', output: 'loaded' },
    ]);
  });

  it('reports each event the actor processes, with the event as its action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'ADD' });
    checkout.send({ type: 'SUBMIT' });
    await untilSent();

    const [, added, submitted] = reportsOf(requests);
    expect(added).toMatchObject({ action: { type: 'ADD' }, origin: undefined });
    expect(added.value.context).toMatchObject({ items: 2 });
    expect(submitted).toMatchObject({ action: { type: 'SUBMIT' }, value: { value: 'review' } });
    expect(submitted.value.tags).toBeUndefined();
  });

  it('reports an event a guard refused, unchanged, its type among those the state handles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'SUBMIT' });
    await untilSent();

    const [connected, refused] = reportsOf(requests);
    expect(refused.action).toEqual({ type: 'SUBMIT' });
    expect(refused.value).toEqual(connected.value);
    expect(refused.value.handles).toContain('SUBMIT');
  });

  it('reports an event no active state handles, unchanged, its type not among those handled', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    checkout.send({ type: 'PAY' } as never);
    await untilSent();

    const [connected, unhandled] = reportsOf(requests);
    expect(unhandled.action).toEqual({ type: 'PAY' });
    expect(unhandled.value).toEqual(connected.value);
    expect(unhandled.value.handles).not.toContain('PAY');
  });

  it('lists the events every active region of a parallel machine handles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const editor = createActor(
      createMachine({
        id: 'editor',
        type: 'parallel',
        on: { RESET: {} },
        states: {
          bold: { initial: 'off', states: { off: { on: { TOGGLE_BOLD: 'on' } }, on: {} } },
          list: { initial: 'none', states: { none: { on: { BULLETS: 'bullets' } }, bullets: {} } },
        },
      }),
    ).start();
    stops.push(reportXStateActor(editor, { identify: 'Editor' }));
    await untilSent();

    expect(reportsOf(requests)[0].value).toMatchObject({
      value: { bold: 'off', list: 'none' },
      handles: ['RESET', 'TOGGLE_BOLD', 'BULLETS'],
    });
  });

  it('shows the output of an actor that is done, and its tags only while it has some', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const order = createActor(
      createMachine({
        id: 'order',
        initial: 'open',
        states: {
          open: { tags: ['editable'], on: { CLOSE: 'closed' } },
          closed: { type: 'final' },
        },
        output: { total: 12 },
      }),
    ).start();
    stops.push(reportXStateActor(order, { identify: 'Order' }));
    order.send({ type: 'CLOSE' });
    await untilSent();

    const [connected, closed] = reportsOf(requests);
    expect(connected.value.tags).toEqual(['editable']);
    expect(closed.value).toMatchObject({ value: 'closed', status: 'done', output: { total: 12 } });
    expect(closed.value).not.toHaveProperty('tags');
  });

  it('reports an event a child processed, under the root, its sender named as the origin', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const checkout = startCheckout();
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    const form = checkout['getSnapshot']().children.paymentForm!;
    form.send({ type: 'TYPE', card: '4242' });
    form.send({ type: 'VALIDATE' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.origin])).toEqual([
      [undefined, undefined],
      [{ type: 'TYPE', card: '4242' }, undefined],
      // (The child moves to `valid` after its parent processed what it sent)
      [{ type: 'FORM_OK' }, 'paymentForm'],
      [{ type: 'VALIDATE' }, undefined],
    ]);
    const children = (reportsOf(requests)[3].value as { children: Record<string, unknown> })
      .children;
    expect(children.paymentForm).toMatchObject({ value: 'valid', context: { card: '4242' } });
  });

  it('reports what an assignment of the root changed, by path', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = createActor(
      createMachine({
        context: { count: 0 },
        on: { INC: { actions: assign({ count: ({ context }) => context.count + 1 }) } },
      }),
    ).start();
    stops.push(reportXStateActor(counter, { identify: 'Counter' }));
    counter.send({ type: 'INC' });
    await untilSent();

    expect(actionsOf(requests)).toEqual([undefined, { type: 'INC' }]);
    expect(requests[0].batch.state).toEqual({
      Counter: { value: {}, status: 'active', handles: ['INC'], context: { count: 1 } },
    });
  });
});
