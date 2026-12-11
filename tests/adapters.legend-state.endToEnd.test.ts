import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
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
