import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { pod, restorePods } from '../src';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { rocketStateReduxDevTools } from '../src/devtools';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * The whole way for an app that keeps its state in another library: the adapter's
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
  rocketStateReduxDevTools.disable();
  restorePods();
  await server.stop();
});

function createCartStore() {
  return createStore(() => ({ items: [] as Array<{ id: number; qty: number }>, total: 0 }));
}

describe('an app without pods reporting to the MCP server', () => {
  it('lets a client see the state of a store, and what one change did to it', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));

    const before = await server.callTool('wait_for_event', { since: '0-0', match: 'zustand/Cart' });
    const { cursor, state } = await server.callTool('get_state');
    expect(before.timedOut).toBe(false);
    expect(state).toEqual({ Cart: { items: [], total: 0 } });

    cartStore.setState({ items: [{ id: 7, qty: 1 }], total: 12 });

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['zustand/Cart']);
    expect(events[0].changed).toEqual(['Cart.items[0]', 'Cart.total']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.changes).toEqual([
      { path: 'Cart.items[0]', after: { id: 7, qty: 1 } },
      { path: 'Cart.total', before: 0, after: 12 },
    ]);
    expect((await server.callTool('get_state', { path: 'Cart.total' })).state).toBe(12);
    expect(await server.callTool('status')).toMatchObject({ connected: true, app: 'Shop' });
  });
});

describe('an app with pods and a store of another library', () => {
  it('shows both in one session, each under its label', async () => {
    rocketStateReduxDevTools.enable({ name: 'Shop', mcp: { port: server.port } });
    const user$ = pod({ name: 'Ada' }, { identify: 'User' });
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));

    user$.name.set('Grace');
    cartStore.setState({ total: 5 });
    await server.callTool('wait_for_event', { since: '0-0', match: 'pod/User' });
    const listed = await server.callTool('list_events');

    expect((listed.events as Array<{ type: string }>).map((event) => event.type)).toEqual([
      'zustand/Cart',
      'pod/User',
      'zustand/Cart',
    ]);
    expect((await server.callTool('get_state')).state).toEqual({
      Cart: { items: [], total: 5 },
      User: { name: 'Grace' },
    });
  });
});
