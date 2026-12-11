import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { splitAtom } from 'jotai/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms, reportJotaiFamily } from '../src/adapters/jotai';
import { listingFamilyMakers } from './adapters.jotai.familyMakers';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { PENDING } from './adapters.jotai.promises';

/**
 * The whole way for an app that keeps its state in Jotai atoms: the adapter's reports
 * cross a real connection to a real server, and a client reads them with the tools a
 * coding agent has.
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

describe('an app reporting Jotai atoms to the MCP server', () => {
  it('lets a client see the state of two atoms, and what one change of an atom did', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const store = createStore();
    const cartAtom = atom({ items: [] as Array<{ id: number; qty: number }>, total: 0 });
    const userAtom = atom({ name: 'Ada' });
    stops.push(reportJotaiAtoms(store, { Cart: cartAtom, User: userAtom }));

    const before = await server.callTool('wait_for_event', { since: '0-0', match: 'jotai/User' });
    const { cursor, state } = await server.callTool('get_state');
    expect(before.timedOut).toBe(false);
    expect(state).toEqual({ Cart: { items: [], total: 0 }, User: { name: 'Ada' } });

    store.set(cartAtom, { items: [{ id: 7, qty: 1 }], total: 12 });

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['jotai/Cart']);
    expect(events[0].changed).toEqual(['Cart.items[0]', 'Cart.total']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.changes).toEqual([
      { path: 'Cart.items[0]', after: { id: 7, qty: 1 } },
      { path: 'Cart.total', before: 0, after: 12 },
    ]);
    expect((await server.callTool('get_state')).state).toEqual({
      Cart: { items: [{ id: 7, qty: 1 }], total: 12 },
      User: { name: 'Ada' },
    });
  });

  it('lets a client see which write changed an atom, with what it was given', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const store = createStore();
    const cartAtom = atom<string[]>([]);
    const addToCartAtom = atom(null, (get, set, item: string) => {
      set(cartAtom, [...get(cartAtom), item]);
    });
    stops.push(
      reportJotaiAtoms(store, { Cart: cartAtom }, { actions: { AddToCart: addToCartAtom } }),
    );
    await server.callTool('wait_for_event', { since: '0-0', match: 'jotai/Cart' });
    const { cursor } = await server.callTool('get_state');

    store.set(addToCartAtom, 'tea');

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['jotai/Cart']);
    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.action).toEqual({ type: 'AddToCart', args: ['tea'] });
    expect(detail.changes).toEqual([{ path: 'Cart[0]', after: 'tea' }]);
  });

  it('lets a client tell a pending async atom from one that resolved to `undefined`', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const store = createStore();
    let resolvePosts: (posts: string[]) => void = () => {};
    const postsAtom = atom(() => new Promise<string[]>((resolve) => (resolvePosts = resolve)));
    const nothingAtom = atom(async () => undefined);
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom, Nothing: nothingAtom }));
    await server.callTool('wait_for_event', { since: '0-0', match: 'jotai/Nothing' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect((await server.callTool('get_state')).state).toEqual({
      Posts: PENDING,
      Nothing: { __type: 'Undefined' },
    });
    const { cursor } = await server.callTool('get_state');
    resolvePosts(['hello']);
    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    expect((await server.callTool('get_state')).state).toEqual({
      Posts: ['hello'],
      Nothing: { __type: 'Undefined' },
    });
  });

  it('lets a client see the change of an item of `splitAtom`, under the label of the list', async () => {
    rocketStateMcp.enable({ name: 'Todos', port: server.port });
    const store = createStore();
    const todosAtom = atom([
      { title: 'tea', done: false },
      { title: 'milk', done: false },
    ]);
    const todoAtomsAtom = splitAtom(todosAtom);
    stops.push(reportJotaiAtoms(store, { Todos: todoAtomsAtom }));
    await server.callTool('wait_for_event', { since: '0-0', match: 'jotai/Todos' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({
      Todos: [
        { title: 'tea', done: false },
        { title: 'milk', done: false },
      ],
    });

    store.set(store.get(todoAtomsAtom)[1], { title: 'milk', done: true });

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => [event.type, event.changed])).toEqual([
      ['jotai/Todos', ['Todos[1].done']],
    ]);
  });

  it.skipIf(listingFamilyMakers.length === 0)(
    'lets a client see each member of a family, and which write changed one',
    async () => {
      const [[, atomFamily]] = listingFamilyMakers;
      rocketStateMcp.enable({ name: 'Todos', port: server.port });
      const store = createStore();
      const todoFamily = atomFamily((id: number) => atom({ title: `todo ${id}`, done: false }));
      todoFamily(1);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      todoFamily(2);
      await server.callTool('wait_for_event', { since: '0-0', match: 'jotai/Todo:2' });
      const { cursor, state } = await server.callTool('get_state');
      expect(state).toEqual({
        'Todo:1': { title: 'todo 1', done: false },
        'Todo:2': { title: 'todo 2', done: false },
      });

      store.set(todoFamily(2), { title: 'todo 2', done: true });

      await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      expect(events.map((event) => [event.type, event.changed])).toEqual([
        ['jotai/Todo:2', ['Todo:2.done']],
      ]);
      const detail = await server.callTool('get_event', { id: events[0].id });
      expect(detail.action).toEqual({ type: 'Todo:2' });
    },
  );
});
