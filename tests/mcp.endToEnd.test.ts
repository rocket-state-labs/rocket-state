import { PassThrough } from 'node:stream';
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import { startMcpServer, type RunningMcpServer } from '../src/mcp/command';

/**
 * The whole way, with nothing stood in for: an app enables the bridge with `mcp`, its
 * reports cross a real connection to a real server, and a client calls the tools over
 * the protocol, in the order a model driving the app would.
 */

let server: RunningMcpServer;
let nextRequestId = 0;

async function callTool(name: string, toolArguments: Record<string, unknown> = {}) {
  nextRequestId += 1;
  const response = await fetch(`http://127.0.0.1:${server.port}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: nextRequestId,
      method: 'tools/call',
      params: { name, arguments: toolArguments },
    }),
  });
  const { result } = (await response.json()) as {
    result: { structuredContent: Record<string, unknown>; isError: boolean };
  };
  expect(result.isError).toBe(false);
  return result.structuredContent;
}

beforeEach(async () => {
  server = await startMcpServer({ port: 0, host: '127.0.0.1', usesStdio: false }, '9.9.9', {
    input: new PassThrough(),
    output: new PassThrough(),
    log: () => {},
  });
});

afterEach(async () => {
  rocketStateReduxDevTools.disable();
  restorePods();
  await server.stop();
});

describe('an app reporting to the MCP server', () => {
  it('lets a client see what one action did: the write, its origin, what it woke, and the new state', async () => {
    rocketStateReduxDevTools.enable({
      name: 'Shop',
      mcp: { port: server.port, host: '127.0.0.1' },
    });
    const cart$ = pod(
      { items: [] as Array<{ id: number; qty: number }>, total: 0 },
      { identify: 'Cart' },
    );
    const [stopSaving] = satellite(
      () => {
        cart$.items.get();
      },
      { identify: 'SaveCart' },
    );
    cart$.total.set(0.5);

    // Before the action: the state, and the cursor to ask from afterwards
    const before = await callTool('wait_for_event', { since: '0-0', match: 'pod/Cart' });
    const { cursor } = await callTool('get_state');
    expect(before.timedOut).toBe(false);

    // The action (in a browser this would be a click on "Add to cart")
    launchPods(() => {
      cart$.items.push({ id: 7, qty: 1 });
      cart$.total.set(12);
    }, origin('AddButton'));

    const waited = await callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    stopSaving();

    expect(waited.timedOut).toBe(false);
    expect(events.map((event) => [event.type, event.origin, event.triggeredBy])).toEqual([
      ['pod/Cart', 'AddButton', undefined],
      ['pod/Cart', 'AddButton', undefined],
      ['satellite/SaveCart', undefined, ['Cart.items']],
    ]);
    expect(events[0].changed).toEqual(['Cart.items[0]']);
    expect(events[1].changed).toEqual(['Cart.total']);

    const detail = await callTool('get_event', { id: events[1].id });
    expect(detail.changes).toEqual([{ path: 'Cart.total', before: 0.5, after: 12 }]);

    const after = await callTool('get_state', { path: 'Cart' });
    expect(after.state).toEqual({ items: [{ id: 7, qty: 1 }], total: 12 });

    const status = await callTool('status');
    expect(status).toMatchObject({ connected: true, app: 'Shop', eventsNeverReceived: 0 });
  });

  it('starts afresh when the app enables the bridge again, as a reload does', async () => {
    const options = { mcp: { port: server.port, host: '127.0.0.1' } };
    rocketStateReduxDevTools.enable(options);
    const count$ = pod(0, { identify: 'Count' });
    count$.set(1);
    const first = await callTool('wait_for_event', { since: '0-0' });

    rocketStateReduxDevTools.disable();
    rocketStateReduxDevTools.enable(options);
    const theme$ = pod('light', { identify: 'Theme' });
    theme$.set('dark');
    const second = await callTool('wait_for_event', { since: first.cursor, timeoutMs: 10_000 });

    expect((second.events as Array<{ type: string }>).map((event) => event.type)).toEqual([
      'pod/Theme',
    ]);
    expect(second.sessionRestarted).toContain('new session');
    expect((await callTool('get_state')).state).toEqual({ Theme: 'dark' });
  });

  it('keeps only as many events as the app asked for', async () => {
    rocketStateReduxDevTools.enable({ mcp: { port: server.port, host: '127.0.0.1', lru: 3 } });
    const count$ = pod(0, { identify: 'Count' });
    for (let value = 1; value <= 5; value += 1) {
      count$.set(value);
    }
    await callTool('wait_for_event', { since: '0-4', timeoutMs: 10_000 });

    const listed = await callTool('list_events');

    // (Event numbers start from a number of the server's own: the last three of five follow one another)
    const numbers = (listed.events as Array<{ id: number }>).map((event) => event.id);
    expect(numbers.map((number) => number - numbers[0])).toEqual([0, 1, 2]);
    expect(numbers[0] % 1000).toBe(3);
    expect(listed.notHeld).toBe('2 events after the cursor are no longer held or never arrived');
    expect((await callTool('status')).eventLimit).toBe(3);
  });

  it('shows values JSON has no form for, with their type', async () => {
    rocketStateReduxDevTools.enable({ mcp: { port: server.port, host: '127.0.0.1' } });
    const loop: { name: string; self?: unknown } = { name: 'loop' };
    loop.self = loop;
    const state$ = pod<Record<string, unknown>>({}, { identify: 'Odd' });

    state$.set({ seen: new Set(['a']), when: new Date(5), loop });
    await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });

    expect((await callTool('get_state', { path: 'Odd', depth: 6 })).state).toEqual({
      seen: { __type: 'Set', value: ['a'] },
      when: { __type: 'Date', value: '1970-01-01T00:00:00.005Z' },
      loop: { name: 'loop', self: { __type: 'Circular' } },
    });
  });

  it('says how many reports were lost while no server was listening', async () => {
    const port = server.port;
    rocketStateReduxDevTools.enable({ mcp: { port, host: '127.0.0.1' } });
    const count$ = pod(0, { identify: 'Count' });
    count$.set(1);
    await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });

    // The server goes away, the app goes on, the server comes back on the same port
    await server.stop();
    count$.set(2);
    count$.set(3);
    await new Promise((resolve) => setTimeout(resolve, 50));
    server = await startMcpServer({ port, host: '127.0.0.1', usesStdio: false }, '9.9.9', {
      input: new PassThrough(),
      output: new PassThrough(),
      log: () => {},
    });
    count$.set(4);
    await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });

    const status = await callTool('status');
    expect(status.eventsNeverReceived).toBe(3);
    expect((await callTool('get_state')).state).toEqual({ Count: 4 });
  });
});
