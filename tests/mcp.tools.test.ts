import { describe, it, expect, vi } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { formatCursor, parseCursor } from '../src/mcp/eventViews';
import { describeStatus } from '../src/mcp/statusView';
import { TOOL_DEFINITIONS } from '../src/mcp/toolDefinitions';
import type { ServerControl } from '../src/mcp/serverControl';
import { callTool, ToolInputError } from '../src/mcp/tools';
import type { WireBatch, WireEvent } from '../src/mcp/wire';

const SESSION_START = Date.UTC(2026, 10, 25, 12, 0, 0);

function batch(first: number, events: WireEvent[], more: Partial<WireBatch> = {}): WireBatch {
  return {
    session: { id: 'session-1', name: 'Shop', startedAt: SESSION_START },
    first,
    events,
    ...more,
  };
}

/** A store that has seen one click on "Add to cart": the write, what it woke, and a request. */
function createStoreAfterAClick(): EventStore {
  const store = new EventStore(0);
  store.receive(
    batch(1, [
      { at: SESSION_START + 10, source: 'pod', identify: 'Cart', value: { items: [], total: 0 } },
    ]),
    SESSION_START + 10,
  );
  store.receive(
    batch(2, [
      {
        at: SESSION_START + 500,
        source: 'pod',
        identify: 'Cart',
        value: { items: [{ id: 7, qty: 1 }], total: 12 },
        origin: 'AddButton',
      },
      {
        at: SESSION_START + 501,
        source: 'satellite',
        identify: 'SaveCart',
        triggeredBy: ['Cart.items'],
      },
      {
        at: SESSION_START + 502,
        source: 'asyncPod',
        identify: 'SaveRequest',
        value: { isLoading: true },
        action: { status: 'loading', args: [7] },
      },
    ]),
    SESSION_START + 502,
  );
  return store;
}

/** A server that can be started and stopped, and remembers what it was asked. */
function createControl(state: 'running' | 'stopped' = 'running') {
  const calls: string[] = [];
  const control = {
    url: state === 'running' ? 'http://127.0.0.1:7717' : (undefined as string | undefined),
    async start(port?: number) {
      calls.push(port === undefined ? 'start' : `start on ${port}`);
      control.url = `http://127.0.0.1:${port ?? 7717}`;
    },
    async stop() {
      calls.push('stop');
      control.url = undefined;
    },
  };
  return { control: control as ServerControl, calls };
}

describe('the tools as a client lists them', () => {
  it('are eight, each with a description and a schema for its arguments', () => {
    expect(TOOL_DEFINITIONS.map((tool) => tool.name)).toEqual([
      'status',
      'start_server',
      'stop_server',
      'get_state',
      'find_in_state',
      'list_events',
      'get_event',
      'wait_for_event',
    ]);
    for (const tool of TOOL_DEFINITIONS) {
      expect(tool.description.length).toBeGreaterThan(40);
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
    }
  });

  it('declare the largest result "maxChars" allows, where they take it, so that Claude Code shows that result in line', () => {
    for (const tool of TOOL_DEFINITIONS) {
      const maxChars = tool.inputSchema.properties.maxChars as { maximum: number } | undefined;

      expect([tool.name, tool._meta?.['anthropic/maxResultSizeChars']]).toEqual([
        tool.name,
        maxChars?.maximum,
      ]);
    }
    expect(
      TOOL_DEFINITIONS.filter((tool) => tool._meta !== undefined).map((tool) => tool.name),
    ).toEqual(['get_state', 'list_events', 'get_event', 'wait_for_event']);
  });

  it('declare no more than the 500,000 characters Claude Code takes from a tool', () => {
    const declared = TOOL_DEFINITIONS.flatMap((tool) =>
      tool._meta === undefined ? [] : [Number(tool._meta['anthropic/maxResultSizeChars'])],
    );

    expect(declared.filter((size) => !(size <= 500000))).toEqual([]);
  });

  it('are marked as only reading, but for the two that start and stop the server, which destroy nothing', () => {
    for (const tool of TOOL_DEFINITIONS) {
      const controlsTheServer = tool.name === 'start_server' || tool.name === 'stop_server';
      expect(tool.annotations).toMatchObject({
        readOnlyHint: !controlsTheServer,
        destructiveHint: false,
      });
    }
  });
});

describe('cursors', () => {
  it('are written and read back', () => {
    expect(parseCursor(formatCursor({ sessionNumber: 3, eventId: 41 }))).toEqual({
      sessionNumber: 3,
      eventId: 41,
    });
  });

  it('are not read from anything else', () => {
    expect(parseCursor('41')).toBeUndefined();
    expect(parseCursor('a-b')).toBeUndefined();
  });
});

describe('status', () => {
  it('says that no app has reported, and what the app has to do', async () => {
    const status = await callTool(new EventStore(0), 'status', {});

    expect(status.connected).toBe(false);
    expect(status.hint).toContain('enable({ mcp: { port } })');
  });

  it('says who is connected, since when, and what is held', async () => {
    const status = describeStatus(createStoreAfterAClick(), SESSION_START + 1000);

    expect(status).toEqual({
      connected: true,
      app: 'Shop',
      sessionStarted: '2026-11-25T12:00:00.000Z',
      lastReportReceived: '2026-11-25T12:00:00.502Z',
      cursor: '1-4',
      eventsHeld: 4,
      eventLimit: 100,
      eventsDroppedOverLimit: 0,
      eventsNeverReceived: 0,
      unchangedReportsNotStored: 0,
      errorEvents: 0,
      labels: [
        { label: 'Cart', source: 'pod', events: 2, msSinceLastChange: 498 },
        { label: 'SaveRequest', source: 'asyncPod', events: 1, msSinceLastChange: 498 },
      ],
      labelledPods: ['Cart', 'SaveRequest'],
    });
  });

  it('says so when nothing has arrived for a while: the app may be gone', () => {
    const status = describeStatus(createStoreAfterAClick(), SESSION_START + 502 + 95_000);

    expect(status.connected).toBe(true);
    expect(status.quiet).toBe(
      'Nothing has arrived for 95 s: the app is idle, or no longer running',
    );
  });

  it('names twenty labelled pods and says how many more there are', () => {
    const store = new EventStore(0);
    const state = Object.fromEntries(Array.from({ length: 50 }, (_, index) => [`Pod ${index}`, 0]));
    store.receive(batch(1, [], { state }));

    const status = describeStatus(store);

    expect(status.labelledPods).toHaveLength(20);
    expect(status.moreLabelledPods).toBe(30);
  });

  it('names the origins whose reports were refused, connected or not', () => {
    const store = new EventStore(0);
    store.refusedOrigins.add('https://shop.example');

    expect(describeStatus(store)).toMatchObject({
      connected: false,
      refusedReportsFrom: ['https://shop.example'],
    });
    store.receive(batch(1, []));
    expect(describeStatus(store).refusedHint).toContain('--allow-origin');
  });

  it('says that the server is running, and where an app reports to', async () => {
    const { control } = createControl();

    const status = await callTool(new EventStore(0), 'status', {}, undefined, control);

    expect(status).toMatchObject({
      running: true,
      url: 'http://127.0.0.1:7717',
      appsReportTo: 'http://127.0.0.1:7717/events',
      connected: false,
    });
  });

  it('says that the server is stopped, how to start it, and still what it holds', async () => {
    const { control } = createControl('stopped');

    const status = await callTool(createStoreAfterAClick(), 'status', {}, undefined, control);

    expect(status.running).toBe(false);
    expect(status.stopped).toContain('Call start_server');
    expect(status).toMatchObject({ connected: true, app: 'Shop', eventsHeld: 4 });
  });

  it('names the filters the app set', async () => {
    const onlyStore = new EventStore(0);
    onlyStore.receive(
      batch(1, [], { session: { id: 'a', name: 'Shop', startedAt: 0, only: ['Cart'] } }),
    );
    const exceptStore = new EventStore(0);
    exceptStore.receive(
      batch(1, [], { session: { id: 'b', name: 'Shop', startedAt: 0, except: ['Theme'] } }),
    );

    expect((await callTool(onlyStore, 'status', {})).onlyReporting).toEqual(['Cart']);
    expect((await callTool(exceptStore, 'status', {})).notReporting).toEqual(['Theme']);
  });
});

describe('start_server', () => {
  it('starts a server that was stopped, and says where apps report to', async () => {
    const { control, calls } = createControl('stopped');

    const result = await callTool(new EventStore(0), 'start_server', {}, undefined, control);

    expect(calls).toEqual(['start']);
    expect(result).toEqual({
      running: true,
      url: 'http://127.0.0.1:7717',
      appsReportTo: 'http://127.0.0.1:7717/events',
    });
  });

  it('says so when the server was already running there', async () => {
    const { control } = createControl();

    const result = await callTool(new EventStore(0), 'start_server', {}, undefined, control);

    expect(result).toMatchObject({ running: true, note: 'It was already running.' });
  });

  it('listens on the port it is given', async () => {
    const { control, calls } = createControl();

    const result = await callTool(
      new EventStore(0),
      'start_server',
      { port: 8123 },
      undefined,
      control,
    );

    expect(calls).toEqual(['start on 8123']);
    expect(result).toEqual({
      running: true,
      url: 'http://127.0.0.1:8123',
      appsReportTo: 'http://127.0.0.1:8123/events',
    });
  });

  it('refuses what is not a port', async () => {
    const { control, calls } = createControl();
    const call = callTool(new EventStore(0), 'start_server', { port: 70000 }, undefined, control);

    await expect(call).rejects.toThrow('"port" must be a whole number from 1 to 65535');
    expect(calls).toEqual([]);
  });

  it('tells the caller why it could not listen, as something the caller can put right', async () => {
    const { control } = createControl('stopped');
    control.start = () => Promise.reject(new Error('Port 7717 is in use by another program.'));
    const call = callTool(new EventStore(0), 'start_server', {}, undefined, control);

    await expect(call).rejects.toThrow(ToolInputError);
    await expect(call).rejects.toThrow('Port 7717 is in use by another program.');
  });

  it('cannot start a store that has no server', async () => {
    await expect(callTool(new EventStore(0), 'start_server', {})).rejects.toThrow(
      'This server cannot be started or stopped through its tools',
    );
  });
});

describe('stop_server', () => {
  it('stops the server, and says how to start it again', async () => {
    const { control, calls } = createControl();

    const result = await callTool(new EventStore(0), 'stop_server', {}, undefined, control);

    expect(calls).toEqual(['stop']);
    expect(result.running).toBe(false);
    expect(result.stopped).toContain('Call start_server');
    expect(result.note).toBeUndefined();
  });

  it('says so when the server was already stopped', async () => {
    const { control } = createControl('stopped');

    const result = await callTool(new EventStore(0), 'stop_server', {}, undefined, control);

    expect(result).toMatchObject({ running: false, note: 'It was already stopped.' });
  });

  it('cannot stop a store that has no server', async () => {
    await expect(callTool(new EventStore(0), 'stop_server', {})).rejects.toThrow(ToolInputError);
  });
});

describe('get_state', () => {
  it('returns the value of every labelled pod, and the cursor of now', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_state', {});

    expect(result).toEqual({
      cursor: '1-4',
      state: {
        Cart: { items: [{ id: 7, qty: 1 }], total: 12 },
        SaveRequest: { isLoading: true },
      },
    });
  });

  it('reads a label that is no plain name quoted, and a bare first step as the plain label', async () => {
    const store = new EventStore(0);
    store.receive(
      batch(1, [], {
        state: {
          app: { config: 'the pod labelled "app"' },
          'app.config': { theme: 'dark', sizes: [1, 2] },
          'Todos [main]': { items: ['a'] },
        },
      }),
    );

    expect((await callTool(store, 'get_state', { path: '["app.config"]' })).state).toEqual({
      theme: 'dark',
      sizes: [1, 2],
    });
    expect((await callTool(store, 'get_state', { path: '["app.config"].sizes[1]' })).state).toBe(2);
    // (A pod labelled `app` exists: `app.config` is its field, never the other pod)
    expect((await callTool(store, 'get_state', { path: 'app.config' })).state).toBe(
      'the pod labelled "app"',
    );
    expect((await callTool(store, 'get_state', { path: 'app' })).state).toEqual({
      config: 'the pod labelled "app"',
    });
  });

  it('takes the longest label that fits only when no pod has the bare first step as its label', async () => {
    const store = new EventStore(0);
    store.receive(
      batch(1, [], {
        state: {
          'app.config': { theme: 'dark' },
          'Todos [main]': { items: ['a'] },
        },
      }),
    );

    expect((await callTool(store, 'get_state', { path: 'app.config.theme' })).state).toBe('dark');
    expect((await callTool(store, 'get_state', { path: 'Todos [main].items[0]' })).state).toBe('a');
    await expect(callTool(store, 'get_state', { path: '["app"]' })).rejects.toThrow(
      'Nothing at "["app"]"',
    );
    await expect(callTool(store, 'get_state', { path: 'nothing.here' })).rejects.toThrow(
      'Nothing at',
    );
  });

  it('returns the part at a path', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_state', {
      path: 'Cart.items[0].qty',
    });

    expect(result).toEqual({ cursor: '1-4', path: 'Cart.items[0].qty', state: 1 });
  });

  it('shows as many levels as asked for', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_state', { depth: 1 });

    expect(result.state).toEqual({
      Cart: '{object with 2 keys}',
      SaveRequest: '{object with 1 keys}',
    });
  });

  it('says which labels there are when nothing is at the path', async () => {
    await expect(
      callTool(createStoreAfterAClick(), 'get_state', { path: 'Basket' }),
    ).rejects.toThrow('Nothing at "Basket". Labels: Cart, SaveRequest');
  });

  it('says that no app has reported, when none has', async () => {
    expect((await callTool(new EventStore(0), 'get_state', {})).connected).toBe(false);
  });

  it('refuses a depth or a path of the wrong kind', async () => {
    const store = createStoreAfterAClick();

    await expect(callTool(store, 'get_state', { depth: 'deep' })).rejects.toThrow(ToolInputError);
    await expect(callTool(store, 'get_state', { depth: 99 })).rejects.toThrow(
      '"depth" must be a whole number from 0 to 12',
    );
    await expect(callTool(store, 'get_state', { path: 5 })).rejects.toThrow(
      '"path" must be a string',
    );
  });
});

describe('list_events', () => {
  it('returns every event held, oldest first, each in a few lines', async () => {
    const result = await callTool(createStoreAfterAClick(), 'list_events', {});

    expect(result).toEqual({
      events: [
        { id: 1, msSinceSessionStart: 10, type: 'pod/Cart', changed: ['Cart'] },
        {
          id: 2,
          msSinceSessionStart: 500,
          type: 'pod/Cart',
          origin: 'AddButton',
          changed: ['Cart.items[0]', 'Cart.total'],
        },
        {
          id: 3,
          msSinceSessionStart: 501,
          type: 'satellite/SaveCart',
          triggeredBy: ['Cart.items'],
        },
        {
          id: 4,
          msSinceSessionStart: 502,
          type: 'asyncPod/SaveRequest',
          action: { status: 'loading', args: [7] },
          changed: ['SaveRequest'],
        },
      ],
      cursor: '1-4',
    });
  });

  it('returns only what came after a cursor', async () => {
    const result = await callTool(createStoreAfterAClick(), 'list_events', { since: '1-1' });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([2, 3, 4]);
  });

  it('returns only what matches', async () => {
    const result = await callTool(createStoreAfterAClick(), 'list_events', { match: 'AddButton' });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([2]);
    expect(result.cursor).toBe('1-4');
  });

  it('stops at the limit, and gives the cursor to go on from', async () => {
    const store = createStoreAfterAClick();

    const firstPage = await callTool(store, 'list_events', { limit: 2 });
    const secondPage = await callTool(store, 'list_events', { limit: 2, since: firstPage.cursor });

    expect(firstPage).toMatchObject({ cursor: '1-2', hasMore: true });
    expect((secondPage.events as Array<{ id: number }>).map((event) => event.id)).toEqual([3, 4]);
  });

  it('says how many events after the cursor it no longer has', async () => {
    const store = new EventStore(0);
    const events: WireEvent[] = [1, 2, 3, 4, 5].map((value) => ({
      at: 0,
      source: 'pod',
      identify: 'Count',
      value,
    }));
    store.receive(batch(1, events, { session: { id: 's', name: 'Shop', startedAt: 0, lru: 2 } }));

    const result = await callTool(store, 'list_events', {});

    expect(result.notHeld).toBe('3 events after the cursor are no longer held or never arrived');
  });

  it('says that an event between the cursor and what it returns never arrived', async () => {
    const store = new EventStore(0);
    store.receive(batch(1, [{ at: 0, source: 'pod', identify: 'Warehouse', value: true }]));
    // Report 2 (`Stock`) was lost on its way: the next batch starts at 3
    store.receive(batch(3, [{ at: 0, source: 'pod', identify: 'Picked', value: 3 }]));

    const result = await callTool(store, 'list_events', { since: '1-1' });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([3]);
    expect(result.notHeld).toBe('1 events after the cursor are no longer held or never arrived');
  });

  it('counts the events let go of and those that never arrived together', async () => {
    const store = new EventStore(0);
    const session = { id: 's', name: 'Shop', startedAt: 0, lru: 3 };
    const count = (value: number): WireEvent => ({
      at: 0,
      source: 'pod',
      identify: 'Count',
      value,
    });
    store.receive(batch(1, [count(1), count(2)], { session }));
    store.receive(batch(4, [count(4), count(5)], { session }));

    // Event 1 was let go of (three are held), and event 3 never arrived
    const result = await callTool(store, 'list_events', { since: '1-0' });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([2, 4, 5]);
    expect(result.notHeld).toBe('2 events after the cursor are no longer held or never arrived');
  });

  it('tells of an event that never arrived on the page it falls in, not before', async () => {
    const store = new EventStore(0);
    const count = (value: number): WireEvent => ({
      at: 0,
      source: 'pod',
      identify: 'Count',
      value,
    });
    store.receive(batch(1, [count(1), count(2)]));
    store.receive(batch(4, [count(4)]));

    const firstPage = await callTool(store, 'list_events', { limit: 2 });
    const secondPage = await callTool(store, 'list_events', { limit: 2, since: firstPage.cursor });

    expect(firstPage).toMatchObject({ cursor: '1-2', hasMore: true });
    expect(firstPage.notHeld).toBeUndefined();
    expect((secondPage.events as Array<{ id: number }>).map((event) => event.id)).toEqual([4]);
    expect(secondPage.notHeld).toBe(
      '1 events after the cursor are no longer held or never arrived',
    );
  });

  it('says there is no more when the page holds the last event', async () => {
    const store = new EventStore(0);
    const count = (value: number): WireEvent => ({
      at: 0,
      source: 'pod',
      identify: 'Count',
      value,
    });
    store.receive(batch(1, [count(1), count(2)]));

    const page = await callTool(store, 'list_events', { limit: 2 });

    expect(page.hasMore).toBeUndefined();
    expect(page.cursor).toBe('1-2');
  });

  it('says there is no more when no event after the page matches', async () => {
    const result = await callTool(createStoreAfterAClick(), 'list_events', {
      match: 'AddButton',
      limit: 1,
    });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([2]);
    expect(result.hasMore).toBeUndefined();
    expect(result.cursor).toBe('1-4');
  });

  it('says so when the cursor is of a session that is over, and returns the new session', async () => {
    const store = createStoreAfterAClick();
    store.receive(
      batch(1, [{ at: 0, source: 'pod', identify: 'Theme', value: 'dark' }], {
        session: { id: 'session-2', name: 'Shop', startedAt: SESSION_START + 60_000 },
      }),
    );

    const result = await callTool(store, 'list_events', { since: '1-4' });

    expect((result.events as Array<{ type: string }>).map((event) => event.type)).toEqual([
      'pod/Theme',
    ]);
    expect(result.sessionRestarted).toContain('new session');
    // The new session's first event has the number after the last one of the session before
    expect(result.cursor).toBe('2-5');
  });

  it('never gives an event of a new session a number an earlier event had', async () => {
    const store = createStoreAfterAClick();
    const numbersBefore = (
      (await callTool(store, 'list_events', {})).events as Array<{ id: number }>
    ).map((event) => event.id);
    store.receive(
      batch(1, [{ at: 0, source: 'pod', identify: 'Theme', value: 'dark' }], {
        session: { id: 'session-2', name: 'Shop', startedAt: SESSION_START + 60_000 },
      }),
    );

    const result = await callTool(store, 'list_events', {});
    const numbers = (result.events as Array<{ id: number }>).map((event) => event.id);

    expect(numbers).toEqual([5]);
    expect(numbersBefore).not.toContain(5);
    expect(result.notHeld).toBeUndefined();
    // The number of an event of the session before finds nothing now, and no other event
    await expect(callTool(store, 'get_event', { id: 1 })).rejects.toThrow(
      'Event 1 is not held (events 5 to 5 are held)',
    );
  });

  it('numbers the events of a server from a number of its own, so that a number kept from before a restart finds none', async () => {
    const store = new EventStore(417);
    store.receive(batch(1, [{ at: 0, source: 'pod', identify: 'Order', value: 1 }]));

    const listed = await callTool(store, 'list_events', {});

    expect((listed.events as Array<{ id: number }>).map((event) => event.id)).toEqual([417001]);
    expect(listed.cursor).toBe('418-417001');
    await expect(callTool(store, 'get_event', { id: 1 })).rejects.toThrow('Event 1 is not held');
  });

  it('starts every server from a number of its own, whatever the clock says', () => {
    vi.useFakeTimers();
    try {
      // (A clock that stands still, or was set back to where it was)
      vi.setSystemTime(Date.UTC(2026, 10, 28, 18));
      const stores = Array.from({ length: 200 }, () => new EventStore());
      const startingNumbers = stores.map((store) => store.noSessionNumber);

      expect(new Set(startingNumbers).size).toBe(200);
      expect(stores.every((store) => store.idsBefore === store.noSessionNumber * 1000)).toBe(true);
      expect(stores.every((store) => Number.isSafeInteger(store.idsBefore + 1_000_000))).toBe(true);
      expect(startingNumbers.every((number) => number >= 1 && number < 2 ** 36)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks for the whole state when a session takes the server over without it', () => {
    const store = createStoreAfterAClick();

    // A second tab of the app, which the server had let go of, reports again
    const wantsState = store.receive(
      batch(9, [{ at: 0, source: 'pod', identify: 'Theme', value: 'dark' }], {
        session: { id: 'session-0', name: 'Other tab', startedAt: SESSION_START - 5000 },
      }),
    );

    expect(wantsState).toBe(true);
    expect(store.session?.id).toBe('session-0');
    expect(Array.from(store.state.keys())).toEqual(['Theme']);
  });

  it('asks for nothing when the batch of a new session carries its state, or the session goes on', () => {
    const store = new EventStore(0);

    expect(store.receive(batch(1, [], { state: {} }))).toBe(false);
    expect(store.receive(batch(1, [{ at: 0, source: 'pod', identify: 'Theme', value: 1 }]))).toBe(
      false,
    );
  });

  it('names twenty of the pods that woke a reaction, and says how many more there were', async () => {
    const store = new EventStore(0);
    const triggeredBy = Array.from({ length: 1000 }, (_, index) => `Cell ${index}`);
    store.receive(batch(1, [{ at: 0, source: 'satellite', identify: 'Sum', triggeredBy }]));

    const listed = await callTool(store, 'list_events', {});
    const one = await callTool(store, 'get_event', { id: 1 });

    const [summary] = listed.events as Array<Record<string, unknown>>;
    expect(summary.triggeredBy).toHaveLength(20);
    expect(summary.moreTriggers).toBe(980);
    expect(one.triggeredBy).toHaveLength(200);
    expect(one.moreTriggers).toBe(800);
  });

  it('says how many more paths an event changed than it names', async () => {
    const store = new EventStore(0);
    const rows = (value: number) => Array.from({ length: 30 }, () => value);
    store.receive(
      batch(1, [
        { at: 0, source: 'pod', identify: 'Rows', value: rows(0) },
        { at: 0, source: 'pod', identify: 'Rows', value: rows(1) },
      ]),
    );

    const result = await callTool(store, 'list_events', { since: '1-1' });

    expect((result.events as Array<{ moreChanges: number }>)[0].moreChanges).toBe(10);
  });

  it('refuses a cursor it did not write, and a limit out of range', async () => {
    const store = createStoreAfterAClick();

    await expect(callTool(store, 'list_events', { since: 'yesterday' })).rejects.toThrow(
      '"since" must be a cursor from an earlier result, not "yesterday"',
    );
    await expect(callTool(store, 'list_events', { limit: 0 })).rejects.toThrow(ToolInputError);
  });
});

describe('get_event', () => {
  it('returns one event with each changed path, the value before and the value after', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_event', { id: 2 });

    expect(result).toEqual({
      id: 2,
      msSinceSessionStart: 500,
      type: 'pod/Cart',
      origin: 'AddButton',
      changes: [
        { path: 'Cart.items[0]', after: { id: 7, qty: 1 } },
        { path: 'Cart.total', before: 0, after: 12 },
      ],
      valueNotShown: 'The whole value after this event: include: "value" adds it',
    });
  });

  it('adds the whole value after the event when asked to', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_event', {
      id: 2,
      include: 'value',
    });

    expect(result.value).toEqual({ items: [{ id: 7, qty: 1 }], total: 12 });
    expect(result.valueNotShown).toBeUndefined();
  });

  it('refuses to include anything but the value', async () => {
    await expect(
      callTool(createStoreAfterAClick(), 'get_event', { id: 2, include: 'state' }),
    ).rejects.toThrow('"include" can only be "value"');
  });

  it('returns a reaction with what triggered it', async () => {
    const result = await callTool(createStoreAfterAClick(), 'get_event', { id: 3 });

    expect(result).toEqual({
      id: 3,
      msSinceSessionStart: 501,
      type: 'satellite/SaveCart',
      triggeredBy: ['Cart.items'],
    });
  });

  describe('the action of one event', () => {
    const selected = { sku: 'B-7', bin: { aisle: 4, shelf: { level: 2, slot: { side: 'left' } } } };
    function createStoreWithADispatch(): EventStore {
      const store = new EventStore(0);
      store.receive(
        batch(1, [
          {
            at: 1000,
            source: 'reducerPod',
            identify: 'Warehouse',
            action: { type: 'SELECT', payload: { selected } },
            value: { selected },
          },
        ]),
      );
      return store;
    }

    it('shows as many levels of the action as the depth asked for', async () => {
      const result = await callTool(createStoreWithADispatch(), 'get_event', {
        id: 1,
        depth: 12,
        include: 'value',
      });

      expect(result.action).toEqual({ type: 'SELECT', payload: { selected } });
      expect(result.value).toEqual({ selected });
    });

    it('cuts the action at the depth asked for, as it cuts the value', async () => {
      const result = await callTool(createStoreWithADispatch(), 'get_event', {
        id: 1,
        depth: 1,
        include: 'value',
      });

      expect(result.action).toEqual({ type: 'SELECT', payload: '{object with 1 keys}' });
      expect(result.value).toEqual({ selected: '{object with 2 keys}' });
    });

    it('shows three levels of it in a list of events, whatever one event shows', async () => {
      const result = await callTool(createStoreWithADispatch(), 'list_events', {});

      const [summary] = result.events as Array<{ action: unknown }>;
      expect(summary.action).toEqual({
        type: 'SELECT',
        payload: { selected: { sku: 'B-7', bin: '{object with 2 keys}' } },
      });
    });
  });

  it('says which events are held when the id is not among them', async () => {
    await expect(callTool(createStoreAfterAClick(), 'get_event', { id: 9 })).rejects.toThrow(
      'Event 9 is not held (events 1 to 4 are held)',
    );
  });

  it('says that no events are held when there are none', async () => {
    const store = new EventStore(0);
    store.receive(batch(1, []));

    await expect(callTool(store, 'get_event', { id: 1 })).rejects.toThrow('no events are held');
  });

  it('needs an id', async () => {
    await expect(callTool(createStoreAfterAClick(), 'get_event', {})).rejects.toThrow(
      ToolInputError,
    );
  });
});

describe('wait_for_event', () => {
  it('returns what happens after the call, as soon as it happens', async () => {
    const store = createStoreAfterAClick();
    const waiting = callTool(store, 'wait_for_event', { timeoutMs: 10_000 });

    store.receive(
      batch(5, [{ at: SESSION_START + 900, source: 'pod', identify: 'Theme', value: 'dark' }]),
    );
    const result = await waiting;

    expect(result).toEqual({
      events: [{ id: 5, msSinceSessionStart: 900, type: 'pod/Theme', changed: ['Theme'] }],
      cursor: '1-5',
      timedOut: false,
    });
  });

  it('returns at once what already happened after the cursor it was given', async () => {
    const result = await callTool(createStoreAfterAClick(), 'wait_for_event', {
      since: '1-3',
      timeoutMs: 10_000,
    });

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([4]);
    expect(result.timedOut).toBe(false);
  });

  it('says, when what it returns came after a gap, that the events in between never arrived', async () => {
    const store = createStoreAfterAClick();
    const waiting = callTool(store, 'wait_for_event', { since: '1-4', timeoutMs: 10_000 });

    // Report 5 was lost on its way
    store.receive(batch(6, [{ at: 0, source: 'pod', identify: 'Picked', value: 3 }]));
    const result = await waiting;

    expect((result.events as Array<{ id: number }>).map((event) => event.id)).toEqual([6]);
    expect(result.notHeld).toBe('1 events after the cursor are no longer held or never arrived');
  });

  it('waits for an event that matches', async () => {
    const store = createStoreAfterAClick();
    const waiting = callTool(store, 'wait_for_event', { match: 'SaveRequest', timeoutMs: 10_000 });

    store.receive(batch(5, [{ at: 0, source: 'pod', identify: 'Theme', value: 'dark' }]));
    store.receive(
      batch(6, [
        { at: 0, source: 'asyncPod', identify: 'SaveRequest', value: { isLoading: false } },
      ]),
    );

    expect(((await waiting).events as Array<{ id: number }>).map((event) => event.id)).toEqual([6]);
  });

  it('says that it timed out, and gives the cursor to wait from again', async () => {
    const result = await callTool(createStoreAfterAClick(), 'wait_for_event', { timeoutMs: 5 });

    expect(result).toEqual({ events: [], cursor: '1-4', timedOut: true });
  });

  it('says what the app has to do when it timed out with no app connected', async () => {
    const result = await callTool(new EventStore(0), 'wait_for_event', { timeoutMs: 5 });

    expect(result).toMatchObject({ timedOut: true, cursor: '0-0' });
    expect(result.hint).toContain('No app has reported');
  });

  it('returns the first events of an app that connected while it waited', async () => {
    const store = new EventStore(0);
    const waiting = callTool(store, 'wait_for_event', { timeoutMs: 10_000 });

    store.receive(batch(1, [{ at: SESSION_START, source: 'pod', identify: 'Cart', value: 1 }]));
    const result = await waiting;

    expect(result.timedOut).toBe(false);
    expect(result.sessionRestarted).toBeUndefined();
    expect(result.cursor).toBe('1-1');
  });

  it('stops waiting when the caller gives up', async () => {
    const caller = new AbortController();
    const waiting = callTool(
      createStoreAfterAClick(),
      'wait_for_event',
      { timeoutMs: 30_000 },
      caller.signal,
    );

    caller.abort();

    expect((await waiting).timedOut).toBe(true);
  });

  it('refuses to wait longer than thirty seconds', async () => {
    await expect(
      callTool(createStoreAfterAClick(), 'wait_for_event', { timeoutMs: 60_000 }),
    ).rejects.toThrow('"timeoutMs" must be a whole number from 0 to 30000');
  });
});

describe('a tool that does not exist', () => {
  it('is an error of the call, not of its arguments', async () => {
    const calling = callTool(new EventStore(0), 'delete_everything', {});

    await expect(calling).rejects.toThrow('Unknown tool: delete_everything');
    await expect(calling).rejects.not.toBeInstanceOf(ToolInputError);
  });
});
