import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { createActor } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateActor, xstateInspector } from '../src/adapters/xstate';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { checkoutMachine } from './adapters.xstate.helpers';

/**
 * The whole way for an app that keeps its state in XState and has no pods: the adapter's
 * reports cross a real connection to a real server, and a client reads them with the
 * tools a coding agent has.
 */

let server: McpServerUnderTest;
const stops: Array<() => void> = [];

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  await server.stop();
});

/** Every event the server lists since `cursor`, once the first of them has arrived. */
async function listEventsSince(cursor: unknown): Promise<Array<Record<string, unknown>>> {
  await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
  const listed = await server.callTool('list_events', { since: cursor });
  return listed.events as Array<Record<string, unknown>>;
}

describe('an app without pods reporting an XState actor to the MCP server', () => {
  it('lets a client see an event a guard refused, and what the active state handles', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const checkout = createActor(checkoutMachine).start();
    stops.push(() => checkout.stop());
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    await server.callTool('wait_for_event', { since: '0-0', match: 'xstate/Checkout' });
    const { cursor } = await server.callTool('get_state', { path: 'Checkout.value' });

    checkout.send({ type: 'SUBMIT' });

    const events = await listEventsSince(cursor);
    // (Nothing changed: the event is listed with no paths)
    expect(events).toEqual([
      {
        id: events[0].id,
        msSinceSessionStart: expect.any(Number),
        type: 'xstate/Checkout',
        action: { type: 'SUBMIT' },
      },
    ]);
    const detail = await server.callTool('get_event', { id: events[0].id, include: 'value' });
    expect(detail).toMatchObject({
      action: { type: 'SUBMIT' },
      value: { value: 'cart', handles: ['ADD', 'SUBMIT', 'FORM_OK'] },
    });
    expect((await server.callTool('get_state', { path: 'Checkout.handles' })).state).toEqual([
      'ADD',
      'SUBMIT',
      'FORM_OK',
    ]);
  });

  it('shows a spawned child kept in context as a small reference, and the child itself in children', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const inspect = xstateInspector({ identify: 'Checkout' });
    stops.push(() => inspect.stopReporting());
    const checkout = createActor(checkoutMachine, { inspect }).start();
    stops.push(() => checkout.stop());
    await server.callTool('wait_for_event', { since: '0-0', match: 'xstate/Checkout' });

    const { state: form } = await server.callTool('get_state', { path: 'Checkout.context.form' });
    const { state: child } = await server.callTool('get_state', {
      path: 'Checkout.children.paymentForm',
    });
    expect(form).toEqual({ xstate$$type: 1, id: 'paymentForm' });
    expect(child).toEqual({
      value: 'editing',
      status: 'active',
      handles: ['TYPE', 'VALIDATE'],
      context: { card: '' },
    });
  });

  it('lets a client see which actor sent an event, and what it changed', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const checkout = createActor(checkoutMachine).start();
    stops.push(() => checkout.stop());
    stops.push(reportXStateActor(checkout, { identify: 'Checkout' }));
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      match: 'xstate/Checkout',
    });

    checkout['getSnapshot']().children.paymentForm!.send({ type: 'VALIDATE' });

    const events = await listEventsSince(cursor);
    const parentMoved = events.find(
      (event) => (event.action as { type: string }).type === 'FORM_OK',
    ) as Record<string, unknown>;
    expect(parentMoved).toMatchObject({
      origin: 'paymentForm',
      changed: expect.arrayContaining(['Checkout.value', 'Checkout.tags']),
    });
    const detail = await server.callTool('get_event', { id: parentMoved.id });
    expect(detail.changes).toEqual(
      expect.arrayContaining([{ path: 'Checkout.value', before: 'cart', after: 'review' }]),
    );
  });
});
