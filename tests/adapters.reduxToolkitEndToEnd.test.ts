import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { configureStoreOnAnyToolkit } from './adapters.reduxToolkitVersion';

/**
 * A Redux Toolkit store reported through the middleware, across a real connection to a
 * real server, read back with the tools a coding agent has.
 */

let server: McpServerUnderTest;
let reporter: ReduxReporter;

beforeEach(async () => {
  server = await startMcpServerUnderTest();
  reporter = reduxReporter({ identify: 'Shop' });
});

afterEach(async () => {
  reporter.stopReporting();
  rocketStateMcp.disable();
  await server.stop();
});

const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] as Array<{ id: number; qty: number }>, total: 0 },
  reducers: {
    added(cart, action: PayloadAction<{ id: number; price: number }>) {
      cart.items.push({ id: action.payload.id, qty: 1 });
      cart.total += action.payload.price;
    },
  },
});

describe('a Redux store reporting to the MCP server', () => {
  it('lets a client see the state, and the action that changed it with what it changed', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const store = configureStoreOnAnyToolkit({
      reducer: { cart: cartSlice.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });

    await server.callTool('wait_for_event', { since: '0-0', match: 'redux/Shop' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Shop: { cart: { items: [], total: 0 } } });

    store.dispatch(cartSlice.actions.added({ id: 7, price: 12 }));

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['redux/Shop']);
    expect(events[0].changed).toEqual(['Shop.cart.items[0]', 'Shop.cart.total']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.action).toEqual({ type: 'cart/added', payload: { id: 7, price: 12 } });
    expect(detail.changes).toEqual([
      { path: 'Shop.cart.items[0]', after: { id: 7, qty: 1 } },
      { path: 'Shop.cart.total', before: 0, after: 12 },
    ]);
    expect((await server.callTool('get_state', { path: 'Shop.cart' })).state).toEqual({
      items: [{ id: 7, qty: 1 }],
      total: 12,
    });
  });

  it("never marks an update of Redux Toolkit's createSlice, which Immer writes as a new state", async () => {
    rocketStateMcp.enable({ port: server.port });
    const shelfSlice = createSlice({
      name: 'shelf',
      initialState: { books: [] as string[] },
      reducers: {
        added(shelf, action: { payload: string }) {
          shelf.books.push(action.payload);
        },
      },
    });
    const store = configureStoreOnAnyToolkit({
      reducer: { shelf: shelfSlice.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });
    const { cursor } = await server.callTool('wait_for_event', { since: '0-0' });
    store.dispatch(shelfSlice.actions.added('Emma'));
    const waited = await server.callTool('wait_for_event', { since: cursor });

    expect(waited.events).toEqual([expect.objectContaining({ changed: ['Shop.shelf.books[0]'] })]);
    expect(waited.events).toEqual([expect.not.objectContaining({ changedInPlace: true })]);
  });
});
