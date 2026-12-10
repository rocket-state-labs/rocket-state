import { PassThrough } from 'node:stream';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { broadcast, rocketStateReduxDevTools } from '../src/devtools';
import { startMcpServer, type RunningMcpServer } from '../src/mcp/command';
import type { WireBatch, WireEvent } from '../src/mcp/wire';
import type { McpOptions } from '../src/types';

/** Stands in for `fetch`: keeps the batch of every request, and answers that it arrived. */
function captureBatches(): WireBatch[] {
  const batches: WireBatch[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    batches.push(JSON.parse(init.body) as WireBatch);
    return { ok: true };
  });
  return batches;
}

/** Lets the requests queued so far leave. */
const untilSent = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Every event sent so far, without the moment it was reported at. */
function sentEvents(batches: WireBatch[]): Array<Omit<WireEvent, 'at'>> {
  return batches.flatMap((batch) => batch.events.map(({ at: _at, ...event }) => event));
}

/** The payload each broadcast carried on the wire, by name. */
async function sendPayloads(payloads: Record<string, unknown>) {
  const batches = captureBatches();
  rocketStateReduxDevTools.enable({ mcp: {} });
  for (const [name, payload] of Object.entries(payloads)) {
    broadcast(name, payload);
  }
  await untilSent();
  return Object.fromEntries(sentEvents(batches).map((event) => [event.identify, event.action]));
}

describe('broadcast() and the MCP server', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  describe('what is sent', () => {
    it('sends one event with the source broadcast, the name, the payload as its action and the origin', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });

      broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));
      await untilSent();

      expect(sentEvents(batches)).toEqual([
        {
          source: 'broadcast',
          identify: 'checkout started',
          origin: 'CheckoutButton',
          action: { cartId: 'c1' },
        },
      ]);
    });

    it('sends neither an action nor a value when no payload is given', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });

      broadcast('checkout started');
      await untilSent();

      expect(sentEvents(batches)).toEqual([{ source: 'broadcast', identify: 'checkout started' }]);
    });

    it('is no part of the state the server is sent', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });
      pod(0, { identify: 'Count' }).set(1);

      broadcast('checkout started', { cartId: 'c1' });
      await untilSent();

      expect(batches.map((batch) => batch.state)).toEqual([{ Count: 1 }]);
    });

    it('is counted among the reports of the session, in the order it was made', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);
      broadcast('between');
      count$.set(2);
      await untilSent();

      expect(batches[0].first).toBe(1);
      expect(sentEvents(batches).map((event) => `${event.source}/${event.identify}`)).toEqual([
        'pod/Count',
        'broadcast/between',
        'pod/Count',
      ]);
    });

    it('sends nothing for what was broadcast before enable()', async () => {
      const batches = captureBatches();
      broadcast('too early');

      rocketStateReduxDevTools.enable({ mcp: {} });
      broadcast('in time');
      await untilSent();

      expect(sentEvents(batches).map((event) => event.identify)).toEqual(['in time']);
    });

    it('sends nothing after disable()', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });
      broadcast('on');
      await untilSent();

      rocketStateReduxDevTools.disable();
      broadcast('off');
      await untilSent();

      expect(sentEvents(batches).map((event) => event.identify)).toEqual(['on']);
    });
  });

  describe('a payload JSON cannot hold', () => {
    it('sends null as null', async () => {
      expect(await sendPayloads({ cleared: null })).toEqual({ cleared: null });
    });

    it('sends a Map, a Set, a Date and a bigint under the tags persist writes', async () => {
      const payloads = await sendPayloads({
        map: new Map([['fuel', 3]]),
        set: new Set(['red']),
        date: new Date('2026-12-05T10:00:00.000Z'),
        bigint: 10n,
      });

      expect(payloads).toEqual({
        map: { __type: 'Map', value: [['fuel', 3]] },
        set: { __type: 'Set', value: ['red'] },
        date: { __type: 'Date', value: '2026-12-05T10:00:00.000Z' },
        bigint: { __type: 'BigInt', value: '10' },
      });
    });

    it('sends a function as its name', async () => {
      function onDone() {}

      expect(await sendPayloads({ callback: onDone })).toEqual({
        callback: { __type: 'Function', value: 'onDone' },
      });
    });

    it('sends a value that contains itself with the loop tagged', async () => {
      const loop: { name: string; self?: unknown } = { name: 'loop' };
      loop.self = loop;

      expect(await sendPayloads({ loop })).toEqual({
        loop: { name: 'loop', self: { __type: 'Circular' } },
      });
    });

    it('sends a value whose getter throws as unserializable, and the next broadcast as usual', async () => {
      const payload = {
        get cartId(): string {
          throw new Error('cannot be read');
        },
      };

      expect(await sendPayloads({ broken: payload, fine: 1 })).toEqual({
        broken: { __type: 'Unserializable' },
        fine: 1,
      });
    });

    it('sends a pod given in place of its value as unserializable', async () => {
      const cart$ = pod({ items: [{ id: 7 }] });

      expect(await sendPayloads({ pod: cart$, value: cart$.peek() })).toEqual({
        pod: { __type: 'Unserializable' },
        value: { items: [{ id: 7 }] },
      });
    });

    it("sends an object of the app's own with a __type field under the tag Object", async () => {
      expect(await sendPayloads({ typed: { __type: 'Order', id: 7 } })).toEqual({
        typed: { __type: 'Object', value: ['Order', { id: 7 }] },
      });
    });
  });

  describe('only and except', () => {
    async function sentNames(mcp: McpOptions, broadcastAll: () => void) {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp });
      broadcastAll();
      await untilSent();
      return sentEvents(batches)
        .filter((event) => event.source === 'broadcast')
        .map((event) => event.identify);
    }

    it('takes a broadcast in by its name with only', async () => {
      const names = await sentNames({ only: ['checkout started'] }, () => {
        broadcast('checkout started');
        broadcast('checkout');
        broadcast('page shown');
      });

      expect(names).toEqual(['checkout started']);
    });

    it('takes a broadcast in by its origin with only', async () => {
      const names = await sentNames({ only: ['CheckoutButton'] }, () => {
        broadcast('checkout started', undefined, origin('CheckoutButton'));
        broadcast('page shown', undefined, origin('Router'));
        launchPods(() => broadcast('launched'), origin('CheckoutButton'));
      });

      expect(names).toEqual(['checkout started', 'launched']);
    });

    it('leaves a broadcast out by its name with except, matched whole', async () => {
      const names = await sentNames({ except: ['mouse moved'] }, () => {
        broadcast('mouse moved');
        broadcast('mouse moved twice');
      });

      expect(names).toEqual(['mouse moved twice']);
    });

    it('leaves a broadcast out by its origin with except, also one taken from a satellite', async () => {
      const names = await sentNames({ except: ['Tracker', 'satellite/Logger'] }, () => {
        broadcast('clicked', undefined, origin('Tracker'));
        const [stop] = satellite(() => broadcast('logged'), { identify: 'Logger' });
        stop();
        broadcast('kept');
      });

      expect(names).toEqual(['kept']);
    });
  });
});

describe('broadcast() reaching a real MCP server', () => {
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

  async function startServer() {
    server = await startMcpServer({ port: 0, host: '127.0.0.1', usesStdio: false }, '9.9.9', {
      input: new PassThrough(),
      output: new PassThrough(),
      log: () => {},
    });
    rocketStateReduxDevTools.enable({
      name: 'Shop',
      mcp: { port: server.port, host: '127.0.0.1' },
    });
  }

  afterEach(async () => {
    rocketStateReduxDevTools.disable();
    restorePods();
    await server.stop();
  });

  it('is returned by wait_for_event and list_events with its payload and origin', async () => {
    await startServer();
    const cart$ = pod({ items: 0 }, { identify: 'Cart' });
    cart$.items.set(1);
    const { cursor } = await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });

    broadcast(
      'checkout started',
      { cartId: 'c1', items: [{ id: 7, qty: 1 }] },
      origin('CheckoutButton'),
    );
    const waited = await callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const listed = await callTool('list_events', { since: cursor });
    const [event] = listed.events as Array<Record<string, unknown>>;

    expect(waited.events).toEqual(listed.events);
    expect(event).toEqual({
      id: event.id,
      msSinceSessionStart: event.msSinceSessionStart,
      type: 'broadcast/checkout started',
      origin: 'CheckoutButton',
      action: { cartId: 'c1', items: ['{object with 2 keys}'] },
    });
  });

  it('is read whole with get_event, and changes nothing get_state returns', async () => {
    await startServer();
    pod({ items: 0 }, { identify: 'Cart' }).items.set(1);
    await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });
    const stateBefore = (await callTool('get_state')).state;

    broadcast('checkout started', { cartId: 'c1', items: [{ id: 7, qty: 1 }] });
    const { events } = await callTool('wait_for_event', { match: 'broadcast/', timeoutMs: 10_000 });
    const [summary] = events as Array<{ id: number }>;
    const detail = await callTool('get_event', { id: summary.id });

    expect(detail).toEqual({
      id: summary.id,
      msSinceSessionStart: detail.msSinceSessionStart,
      type: 'broadcast/checkout started',
      action: { cartId: 'c1', items: [{ id: 7, qty: 1 }] },
    });
    expect((await callTool('get_state')).state).toEqual(stateBefore);
  });

  it('is found by match, by its name or its origin', async () => {
    await startServer();
    pod(0, { identify: 'Count' }).set(1);
    broadcast('checkout started', undefined, origin('CheckoutButton'));
    broadcast('page shown');
    await callTool('wait_for_event', { since: '0-0', match: 'page shown', timeoutMs: 10_000 });

    const byName = await callTool('list_events', { match: 'broadcast/checkout' });
    const byOrigin = await callTool('list_events', { match: 'checkoutbutton' });

    expect((byName.events as Array<{ type: string }>).map((event) => event.type)).toEqual([
      'broadcast/checkout started',
    ]);
    expect(byOrigin.events).toEqual(byName.events);
  });

  it('is counted by status among the events held, and is no labelled pod', async () => {
    await startServer();
    broadcast('app started');
    await callTool('wait_for_event', { since: '0-0', timeoutMs: 10_000 });

    const status = await callTool('status');

    expect(status).toMatchObject({ connected: true, eventsHeld: 1, labelledPods: [] });
  });
});
