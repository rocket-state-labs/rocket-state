import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore, zustandReporter } from '../src/adapters/zustand';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import {
  createAsyncStorage,
  createMiddlewareStore,
  createTestStore,
  isZustandAtLeast,
  middlewares,
  persistOptions,
  type NamedSet,
  type ZustandMiddleware,
} from './adapters.zustandStores';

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

// (`store.persist.hasHydrated()` is there from Zustand 3.6.3 on)
describe.skipIf(!isZustandAtLeast('3.6.3'))(
  'an app reporting a Zustand store with `zustandReporter()` inside `persist`',
  () => {
    it('lets a client see the action of a write, and which change the hydration made', async () => {
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      const storage = createAsyncStorage({
        cart: JSON.stringify({ state: { items: ['saved'] }, version: 0 }),
      });
      const reporter = zustandReporter({ identify: 'Cart' });
      stops.push(() => reporter.stopReporting());
      const cartStore = createMiddlewareStore<{ items: string[]; add: (item: string) => void }>(
        (middlewares.persist as ZustandMiddleware)(
          reporter((set: NamedSet<{ items: string[] }>) => ({
            items: [],
            add: (item: string) =>
              set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
          })),
          persistOptions('cart', storage),
        ),
      );
      const { cursor } = await server.callTool('wait_for_event', {
        since: '0-0',
        match: 'zustand/Cart',
      });

      cartStore.getState().add('tea');
      await storage.answerReads();

      await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      expect(events.map((event) => [event.action, event.origin, event.changed])).toEqual([
        [{ type: 'cart/add' }, undefined, ['Cart.items[0]']],
        [undefined, 'persist', ['Cart.items[0]']],
      ]);
      const hydration = await server.callTool('get_event', { id: events[1].id });
      expect(hydration.changes).toEqual([{ path: 'Cart.items[0]', before: 'tea', after: 'saved' }]);
    });
  },
);
