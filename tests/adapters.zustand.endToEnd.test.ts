import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { createTestStore } from './adapters.zustandStores';

/**
 * The whole way for an app that keeps its state in Zustand and has no pods: the
 * adapter's reports cross a real connection to a real server, and a client reads them
 * with the tools a coding agent has.
 */

interface CartState {
  items: Array<{ id: number; qty: number }>;
  total: number;
  add: (id: number, price: number) => void;
}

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

describe('an app without pods reporting a Zustand store to the MCP server', () => {
  it('lets a client see the state of the store, and what one change did to it', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cartStore = createTestStore<CartState>((set) => ({
      items: [],
      total: 0,
      add: (id, price) =>
        set((state) => ({ items: [...state.items, { id, qty: 1 }], total: state.total + price })),
    }));
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));

    const before = await server.callTool('wait_for_event', { since: '0-0', match: 'zustand/Cart' });
    const { cursor, state } = await server.callTool('get_state', { path: 'Cart.total' });
    expect(before.timedOut).toBe(false);
    expect(state).toBe(0);

    cartStore.getState().add(7, 12);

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
    expect((await server.callTool('get_state', { path: 'Cart.items' })).state).toEqual([
      { id: 7, qty: 1 },
    ]);
    expect(await server.callTool('status')).toMatchObject({ connected: true, app: 'Shop' });
  });
});
