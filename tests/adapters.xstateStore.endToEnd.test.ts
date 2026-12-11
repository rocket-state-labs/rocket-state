import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateStore, type XStateStore } from '../src/adapters/xstate';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { isXStateStoreAtLeast } from './adapters.xstate.release';
import { createCartStore } from './adapters.xstateStore.stores';

/**
 * A store of XState Store reported across a real connection to a real server, read back
 * with the tools a coding agent has.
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

describe('an app without pods reporting an XState Store store to the MCP server', () => {
  it('lets a client see the store, and the event that changed it (2.2.0 on: by name)', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cart = createCartStore();
    stops.push(reportXStateStore(cart as unknown as XStateStore, { identify: 'Cart' }));
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      match: 'xstateStore/Cart',
    });

    cart.send({ type: 'add', item: 'tea' });

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events).toEqual([
      expect.objectContaining({
        type: 'xstateStore/Cart',
        changed: ['Cart.context.items[0]'],
        // (Before 2.2.0 a store cannot be inspected: its changes have no action)
        ...(isXStateStoreAtLeast('2.2.0') ? { action: { type: 'add', item: 'tea' } } : {}),
      }),
    ]);
    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.changes).toEqual([{ path: 'Cart.context.items[0]', after: 'tea' }]);
    expect((await server.callTool('get_state', { path: 'Cart' })).state).toEqual({
      status: 'active',
      context: { items: ['tea'] },
    });
  });
});
