import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { proxy, ref } from 'valtio/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * A Valtio state's reports cross a real connection to a real server, and a client reads
 * them with the tools a coding agent has.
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

describe('a Valtio app reporting to the MCP server', () => {
  it('lets a client see the state of a proxy, and what one turn of mutations did to it', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cart = proxy({ items: [] as Array<{ id: number; qty: number }>, total: 0 });
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));

    const before = await server.callTool('wait_for_event', { since: '0-0', match: 'valtio/Cart' });
    const { cursor, state } = await server.callTool('get_state');
    expect(before.timedOut).toBe(false);
    expect(state).toEqual({ Cart: { items: [], total: 0 } });

    cart.items.push({ id: 7, qty: 1 });
    cart.total = 12;

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['valtio/Cart']);
    expect(events[0].changed).toEqual(['Cart.items[0]', 'Cart.total']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.changes).toEqual([
      { path: 'Cart.items[0]', after: { id: 7, qty: 1 } },
      { path: 'Cart.total', before: 0, after: 12 },
    ]);
    expect((await server.callTool('get_state', { path: 'Cart.items[0].qty' })).state).toBe(1);
  });

  it('lets a client see what select reports, and what a change did to it', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const editor = proxy({ value: { text: '' }, history: ref({ steps: [] as string[] }) });
    stops.push(reportValtioProxy(editor, { identify: 'Editor', select: (state) => state.value }));
    await server.callTool('wait_for_event', { since: '0-0', match: 'valtio/Editor' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Editor: { text: '' } });

    editor.value.text = 'draft';
    editor.history.steps.push('draft');

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => [event.type, event.action, event.changed])).toEqual([
      ['valtio/Editor', undefined, ['Editor.text']],
    ]);
  });
});
