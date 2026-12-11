import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { autorun, flow, makeAutoObservable, observable, reaction, runInAction } from 'mobx';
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
  vi.restoreAllMocks();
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

  it('lets a client see computed values, the steps of a flow and the reaction a write came through', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const cart = new CartStore();
    stops.push(
      reaction(
        () => cart.total,
        (total) => {
          cart.lines.push({ id: 0, qty: total > 10 ? 1 : 0 });
        },
        { name: 'addFreeGift' },
      ),
      reportMobxObservable(cart, { identify: 'Cart', computeds: ['isEmpty'] }),
    );
    const loadLine = flow(function* load(id: number) {
      const price: number = yield Promise.resolve(12);
      cart.addLine(id, price);
    });

    await server.callTool('wait_for_event', { since: '0-0', match: 'mobx/Cart' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Cart: { lines: [], total: 0, isEmpty: true } });

    await loadLine(7);
    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    // (The watcher runs before the reaction, which wakes it again: two changes)
    expect(events.map((event) => event.changed)).toEqual([
      ['Cart.lines[0]', 'Cart.total', 'Cart.isEmpty'],
      ['Cart.lines[1]'],
    ]);

    const step = { type: 'load', args: [7], flow: { run: expect.any(Number), step: 1 } };
    expect((await server.callTool('get_event', { id: events[0].id })).action).toEqual(step);
    expect((await server.callTool('get_event', { id: events[1].id })).action).toEqual({
      ...step,
      via: ['addFreeGift'],
    });
    expect((await server.callTool('get_state', { path: 'Cart.isEmpty' })).state).toBe(false);
  });

  it('lets a client see a root store that is not observable, without what it omits', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const rootStore = { api: { token: 'secret-token' }, cart: new CartStore() };
    stops.push(reportMobxObservable(rootStore, { identify: 'Root', omit: ['api'] }));

    await server.callTool('wait_for_event', { since: '0-0', match: 'mobx/Root' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Root: { cart: { lines: [], total: 0 } } });

    rootStore.cart.addLine(7, 12);
    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.changed)).toEqual([
      ['Root.cart.lines[0]', 'Root.cart.total'],
    ]);
    expect((await server.callTool('get_event', { id: events[0].id })).action).toEqual({
      type: 'addLine',
      args: [7, 12],
    });
  });

  it('lists the error a MobX reaction threw, which MobX only prints', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rocketStateMcp.enable({ port: server.port });
    const cart = observable({ items: 0 });
    stops.push(reportMobxObservable(cart, { identify: 'Cart' }));
    stops.push(
      autorun(function saveCart() {
        if (cart.items > 0) {
          throw new Error('Saving failed');
        }
      }),
    );
    const { cursor } = await server.callTool('wait_for_event', { since: '0-0' });
    runInAction(() => {
      cart.items = 1;
    });
    const waited = await server.callTool('wait_for_event', {
      since: cursor,
      source: 'error',
    });

    expect(waited.events).toEqual([
      expect.objectContaining({
        type: 'error/mobx reaction',
        action: { reaction: 'saveCart' },
        error: 'Error: Saving failed',
      }),
    ]);
  });
});
