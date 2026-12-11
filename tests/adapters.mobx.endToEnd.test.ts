import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { makeAutoObservable } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * A MobX store reported across a real connection to a real server, and read back with
 * the tools a coding agent has.
 */

class CartStore {
  lines: Array<{ id: number; qty: number }> = [];
  total = 0;

  constructor() {
    makeAutoObservable(this);
  }

  get isEmpty() {
    return this.lines.length === 0;
  }

  addLine(id: number, price: number) {
    this.lines.push({ id, qty: 1 });
    this.total += price;
  }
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

describe('an app that keeps its state in MobX, reporting to the MCP server', () => {
  it('lets a client see the store, and which action changed what', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cart = new CartStore();
    stops.push(reportMobxObservable(cart, { identify: 'Cart' }));

    await server.callTool('wait_for_event', { since: '0-0', match: 'mobx/Cart' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Cart: { lines: [], total: 0 } });

    cart.addLine(7, 12);

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['mobx/Cart']);
    expect(events[0].changed).toEqual(['Cart.lines[0]', 'Cart.total']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.action).toEqual({ type: 'addLine', args: [7, 12] });
    expect(detail.changes).toEqual([
      { path: 'Cart.lines[0]', after: { id: 7, qty: 1 } },
      { path: 'Cart.total', before: 0, after: 12 },
    ]);
    expect((await server.callTool('get_state', { path: 'Cart' })).state).toEqual({
      lines: [{ id: 7, qty: 1 }],
      total: 12,
    });
  });
});
