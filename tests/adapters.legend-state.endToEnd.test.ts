import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
import { synced } from '@legendapp/state-v3/sync';
import { rocketStateMcp } from '../src/adapters';
import { reportLegendObservable } from '../src/adapters/legend-state';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * A Legend-State observable reported across a real connection to a real server, and
 * read back with the tools a coding agent has, for each release installed. (Typed against
 * version 3's functions, as `adapters.legend-state.test.ts` explains.)
 */
const legendStateVersions = [
  {
    name: `Legend-State ${legendStateV2Version}`,
    legendState: legendStateV2 as unknown as typeof legendStateV3,
  },
  { name: `Legend-State ${legendStateV3Version}`, legendState: legendStateV3 },
];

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

describe.each(legendStateVersions)('a $name observable on the MCP server', ({ legendState }) => {
  it('lets a client see its state, and what a nested write did to it', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const shop$ = legendState.observable({
      cart: { items: [{ id: 7, qty: 1 }], total: 12 },
      tags: new Set(['new']),
    });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));

    const before = await server.callTool('wait_for_event', { since: '0-0', match: 'legend/Shop' });
    const { cursor, state } = await server.callTool('get_state', { depth: 6 });
    expect(before.timedOut).toBe(false);
    expect(state).toEqual({
      Shop: {
        cart: { items: [{ id: 7, qty: 1 }], total: 12 },
        tags: { __type: 'Set', value: ['new'] },
      },
    });

    shop$.cart.items[0].qty.set(2);

    await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual(['legend/Shop']);
    expect(events[0].changed).toEqual(['Shop.cart.items[0].qty']);

    const detail = await server.callTool('get_event', { id: events[0].id });
    expect(detail.changes).toEqual([{ path: 'Shop.cart.items[0].qty', before: 1, after: 2 }]);
    expect((await server.callTool('get_state', { path: 'Shop.cart.items[0]' })).state).toEqual({
      id: 7,
      qty: 2,
    });
  });
});

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

describe(`the sync state of a Legend-State ${legendStateV3Version} observable on the MCP server`, () => {
  it('lets a client read that a save is in flight, that it failed, and what its pending list holds', async () => {
    rocketStateMcp.enable({ name: 'Todos', port: server.port });
    // (3.0.0-alpha releases set `error` for a failed save only when retries are asked for)
    const retryOnce = legendStateV3Version.includes('-alpha.') ? { retry: { times: 0 } } : {};
    const todos$ = legendStateV3.observable(
      synced({
        initial: { items: [] as string[] },
        get: () => ({ items: ['tea'] }),
        set: async () => {
          await wait(5);
          throw new Error('offline');
        },
        ...retryOnce,
      }),
    );
    stops.push(
      reportLegendObservable(todos$, {
        identify: 'Todos',
        syncState: legendStateV3.syncState(todos$),
      }),
    );
    await wait(20);
    const { cursor } = await server.callTool('get_state');

    todos$.items.push('cake');

    const inFlight = await server.callTool('wait_for_event', {
      since: cursor,
      match: 'legend/Todos sync',
      timeoutMs: 10_000,
    });
    expect(inFlight.timedOut).toBe(false);
    await wait(30);
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    const saveStarted = events.find((event) =>
      ((event.changed as string[] | undefined) ?? []).includes('Todos sync.isSetting'),
    );
    const startDetail = await server.callTool('get_event', { id: saveStarted?.id });
    expect(startDetail.changes).toContainEqual({
      path: 'Todos sync.isSetting',
      before: false,
      after: true,
    });
    expect(events.flatMap((event) => event.changed ?? [])).toContain('Todos sync.error');

    const syncState = (await server.callTool('get_state', { path: 'Todos sync', depth: 4 }))
      .state as Record<string, unknown>;
    expect(syncState.error).toEqual({ __type: 'Error', value: 'Error: offline' });
    expect(syncState.pendingChanges).toEqual({ 'items/1': { previous: null, value: 'cake' } });
  });
});
