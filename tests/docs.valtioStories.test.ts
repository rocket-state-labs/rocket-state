import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { proxy } from 'valtio/vanilla';
import { proxySet } from 'valtio/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * Valtio's pages tell two bugs an agent finds: the replay on the first page (one proxy kept in
 * two places, `valtioReplay.ts`) and the worked session (a `Set` of the language Valtio never
 * watched, `worked-session.md`). Their rows were copied from one recorded run; these run both
 * stories against a real server again, so that a change of the adapter, the server or Valtio
 * that would make a page untrue fails here.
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

/** Starts a session, as the app does after a reload, and reports `state` as `Shop`. */
async function connect(state: object): Promise<string> {
  rocketStateMcp.disable();
  rocketStateMcp.enable({ name: 'Orbit Supply', port: server.port });
  stops.push(reportValtioProxy(state, { identify: 'Shop' }));
  await server.callTool('wait_for_event', { since: '0-0', match: 'valtio/Shop', timeoutMs: 2000 });
  const { cursor } = await server.callTool('status');
  return cursor as string;
}

async function changesSince(cursor: string): Promise<unknown[]> {
  const { events } = await server.callTool('wait_for_event', {
    since: cursor,
    settleMs: 100,
    detail: 'changes',
  });
  return (events as Array<{ changes: unknown }>).map((event) => event.changes);
}

function createCatalogue() {
  return proxy({
    products: [
      { id: 1, name: 'Fuel cell' },
      { id: 2, name: 'Heat shield' },
    ],
    editing: null as { id: number; name: string } | null,
  });
}

describe("the replay on Valtio's first page", () => {
  it('shows one write changing two paths while the form holds the product itself', async () => {
    const shop = createCatalogue();
    const cursor = await connect(shop);
    shop.editing = shop.products.find((product) => product.id === 2) ?? null;
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (shop.editing !== null) {
      shop.editing.name = 'Heat shield Mk II';
    }

    expect(await changesSince(cursor)).toEqual([
      [{ path: 'Shop.editing', before: null, after: { id: 2, name: 'Heat shield' } }],
      [
        { path: 'Shop.products[1].name', before: 'Heat shield', after: 'Heat shield Mk II' },
        { path: 'Shop.editing.name', before: 'Heat shield', after: 'Heat shield Mk II' },
      ],
    ]);
  });

  it('shows one path once the form holds a copy', async () => {
    const shop = createCatalogue();
    const cursor = await connect(shop);
    const product = shop.products.find((candidate) => candidate.id === 2);
    shop.editing = product === undefined ? null : { ...product };
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (shop.editing !== null) {
      shop.editing.name = 'Heat shield Mk II';
    }

    expect(await changesSince(cursor)).toEqual([
      [{ path: 'Shop.editing', before: null, after: { id: 2, name: 'Heat shield' } }],
      [{ path: 'Shop.editing.name', before: 'Heat shield', after: 'Heat shield Mk II' }],
    ]);
  });
});

describe("the worked session of Valtio's pages", () => {
  it('finds no event after a write into a Set of the language, and the Set empty on the server', async () => {
    const shop = proxy({ items: ['fuel-cell'], saved: new Set<string>() });
    const cursor = await connect(shop);
    shop.saved.add('fuel-cell');

    const waited = await server.callTool('wait_for_event', { since: cursor, timeoutMs: 300 });
    const read = await server.callTool('get_state', { path: 'Shop.saved' });
    expect(waited).toMatchObject({ events: [], timedOut: true });
    expect(read.state).toEqual({ __type: 'Set', value: [] });
  });

  it('finds the write as an event once the Set is a proxySet()', async () => {
    const shop = proxy({ items: ['fuel-cell'], saved: proxySet<string>() });
    const cursor = await connect(shop);
    shop.saved.add('fuel-cell');

    expect(await changesSince(cursor)).toEqual([
      [
        {
          path: 'Shop.saved',
          before: { __type: 'Set', value: [] },
          after: { __type: 'Set', value: ['fuel-cell'] },
        },
      ],
    ]);
  });
});
