import { describe, it, expect } from 'vitest';
import { resultSize } from '../src/mcp/budget';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireEvent } from '../src/mcp/wire';

const SESSION = { id: 'session-1', name: 'Shop', startedAt: 0 };

function createStore(events: WireEvent[]): EventStore {
  const store = new EventStore(0);
  store.receive({ session: SESSION, first: 1, events });
  return store;
}

/** A store of another library that holds forty lists of twenty rows of ten fields. */
function largeStoreValue() {
  const row = (index: number) =>
    Object.fromEntries(Array.from({ length: 10 }, (_item, field) => [`field${field}`, index]));
  const list = Array.from({ length: 20 }, (_item, index) => row(index));
  return Object.fromEntries(Array.from({ length: 40 }, (_item, key) => [`table${key}`, list]));
}

/** An app with thirty such stores. */
function createStoreOfLargeStores(): EventStore {
  return createStore(
    Array.from({ length: 30 }, (_item, index) => ({
      at: index,
      source: 'redux',
      identify: `Store${index}`,
      value: largeStoreValue(),
    })),
  );
}

describe('get_state of a state too large to show whole', () => {
  it('stays under the size it was given, by default', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {});

    expect(resultSize(result)).toBeLessThanOrEqual(24000);
  });

  it('returns an outline: each label with its source, kind, size and first keys', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {});

    const outline = result.outline as Record<string, unknown>;
    expect(outline.Store0).toEqual({
      source: 'redux',
      kind: 'object',
      size: 40,
      keys: Array.from({ length: 20 }, (_item, key) => `table${key}`),
    });
    expect(result.state).toBeUndefined();
  });

  it('says why it is an outline, and how to read deeper', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {});

    expect(result.tooLarge).toMatch(
      /^The whole state is \d+ characters even 2 levels deep, over "maxChars" \(24000\): this is its outline\. Give "path"/,
    );
  });

  it('names as many labels as fit, and counts the rest', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', { maxChars: 2000 });

    expect(Object.keys(result.outline as object).length).toBeLessThan(30);
    expect(result.moreLabels).toBe(30 - Object.keys(result.outline as object).length);
  });

  it('names the kind and size of lists, strings, tags and other values in the outline', async () => {
    const store = createStore([]);
    store.receive({
      session: SESSION,
      first: 1,
      events: [],
      state: {
        List: [1, 2],
        Text: 'tea',
        Users: { __type: 'Map', value: [['u1', 1]] },
        When: { __type: 'Date', value: '2026-12-11' },
        Count: 3,
        Nothing: null,
        Big: Object.fromEntries(
          Array.from({ length: 30 }, (_item, key) => [`key${key}`, 'x'.repeat(300)]),
        ),
      },
    });

    const result = await callTool(store, 'get_state', { maxChars: 4000 });

    expect(result.outline).toEqual({
      List: { kind: 'list', size: 2 },
      Text: { kind: 'string', size: 3 },
      Users: { kind: 'Map', size: 1 },
      When: { kind: 'Date' },
      Count: { kind: 'number' },
      Nothing: { kind: 'null' },
      Big: {
        kind: 'object',
        size: 30,
        keys: Array.from({ length: 20 }, (_item, key) => `key${key}`),
      },
    });
  });

  it('shows the whole state less deep when that fits, and says at which depth', async () => {
    const store = createStore([
      { at: 0, source: 'zustand', identify: 'Shop', value: largeStoreValue() },
    ]);

    const result = await callTool(store, 'get_state', {});

    expect(result.depthUsed).toBe(2);
    expect(result.shallower).toBe(
      'Shown 2 levels deep instead of 4 to fit "maxChars": ask for one part with "path", or raise "maxChars" (up to 60000)',
    );
  });

  it('shows more when "maxChars" is raised', async () => {
    const store = createStore([
      { at: 0, source: 'zustand', identify: 'Shop', value: largeStoreValue() },
    ]);

    const result = await callTool(store, 'get_state', { maxChars: 60000 });

    expect(result.depthUsed).toBe(3);
  });

  it('refuses a "maxChars" above the ceiling', async () => {
    await expect(
      callTool(createStoreOfLargeStores(), 'get_state', { maxChars: 100000 }),
    ).rejects.toThrow('"maxChars" must be a whole number from 2000 to 60000');
  });
});

describe('get_state of a path too large to show as deep as asked', () => {
  it('lowers the depth until it fits, and says what depth was used', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      path: 'Store0',
      depth: 12,
    });

    expect(resultSize(result)).toBeLessThanOrEqual(24000);
    expect(result.depthUsed).toBe(2);
    expect(result.shallower).toContain('ask for a deeper part with "path"');
  });

  it('shows it as deep as asked when it fits', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      path: 'Store0.table0[0]',
    });

    expect(result.state).toEqual(largeStoreValue().table0[0]);
    expect(result.depthUsed).toBeUndefined();
  });
});

describe('get_state of several paths', () => {
  it('returns each value by its path', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      paths: ['Store0.table0[0].field1', 'Store5.table3[2].field9'],
    });

    expect(result.values).toEqual({ 'Store0.table0[0].field1': 0, 'Store5.table3[2].field9': 2 });
  });

  it('reads "path" with them', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      path: 'Store1.table0[1].field0',
      paths: ['Store2.table0[2].field0'],
    });

    expect(result.values).toEqual({ 'Store1.table0[1].field0': 1, 'Store2.table0[2].field0': 2 });
  });

  it('says which of them name nothing, and why', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      paths: ['Store0.table0[0].field1', 'Basket'],
    });

    expect(result.values).toEqual({ 'Store0.table0[0].field1': 0 });
    expect((result.notFound as Record<string, string>).Basket).toMatch(
      /^Nothing at "Basket"\. Labels: Store0, Store1/,
    );
  });

  it('lowers the depth of all of them together until they fit', async () => {
    const result = await callTool(createStoreOfLargeStores(), 'get_state', {
      paths: ['Store0', 'Store1'],
    });

    expect(resultSize(result)).toBeLessThanOrEqual(24000);
    expect(result.depthUsed).toBe(1);
  });

  it('refuses more than twenty', async () => {
    const paths = Array.from({ length: 21 }, (_item, index) => `Store${index}`);

    await expect(callTool(createStoreOfLargeStores(), 'get_state', { paths })).rejects.toThrow(
      '"paths" may name at most 20 paths',
    );
  });
});

describe('a page of events with detail: "changes"', () => {
  it('gives each change with its values before and after', async () => {
    const store = createStore([
      { at: 0, source: 'zustand', identify: 'Cart', value: { items: [], total: 0 } },
      { at: 1, source: 'zustand', identify: 'Cart', value: { items: [7], total: 12 } },
    ]);

    const listed = await callTool(store, 'list_events', { since: '1-1', detail: 'changes' });

    expect(listed.events).toEqual([
      {
        id: 2,
        msSinceSessionStart: 1,
        type: 'zustand/Cart',
        changes: [
          { path: 'Cart.items[0]', after: 7 },
          { path: 'Cart.total', before: 0, after: 12 },
        ],
      },
    ]);
  });

  it('is made less deep to fit, and says so', async () => {
    const store = createStoreOfLargeStores();

    const listed = await callTool(store, 'list_events', { detail: 'changes', limit: 3 });

    expect(resultSize(listed)).toBeLessThanOrEqual(24000);
    expect(listed.shallower).toBe(
      'Shown 1 levels deep instead of 3 to fit "maxChars": get_event shows one event in full, or raise "maxChars" (up to 60000)',
    );
  });

  it('holds as many events as fit, and goes on from the last one shown', async () => {
    const store = createStoreOfLargeStores();

    const listed = await callTool(store, 'list_events', { detail: 'changes', maxChars: 2000 });
    const shown = listed.events as Array<{ id: number }>;
    const next = await callTool(store, 'list_events', {
      cursor: listed.cursor,
      detail: 'changes',
      maxChars: 2000,
    });

    expect(shown.length).toBeLessThan(20);
    expect(listed.hasMore).toBe(true);
    expect(listed.cut).toBe(
      `${20 - shown.length} more events did not fit "maxChars": go on from the cursor`,
    );
    expect((next.events as Array<{ id: number }>)[0].id).toBe(shown[shown.length - 1].id + 1);
  });

  it('refuses a detail it does not know', async () => {
    await expect(
      callTool(createStoreOfLargeStores(), 'list_events', { detail: 'values' }),
    ).rejects.toThrow('"detail" must be one of: paths, changes');
  });
});

describe('one event too large to show as deep as asked', () => {
  it('is made less deep to fit, and says so', async () => {
    const store = createStoreOfLargeStores();

    const event = await callTool(store, 'get_event', { id: 1, depth: 12, include: 'value' });

    expect(resultSize(event)).toBeLessThanOrEqual(24000);
    expect(event.shallower).toContain('get_state with a path reads one part of the value now');
  });
});

describe('an action in a page of events', () => {
  it("shows the fields of a request's arguments, one level deeper than before", async () => {
    const store = createStore([
      {
        at: 0,
        source: 'redux',
        identify: 'Shop',
        action: {
          type: 'api/executeQuery/fulfilled',
          meta: { arg: { endpointName: 'getUser', originalArgs: { id: 7 }, type: 'query' } },
        },
        value: {},
      },
    ]);

    const [event] = (await callTool(store, 'list_events', {})).events as Array<{ action: unknown }>;

    expect(event.action).toEqual({
      type: 'api/executeQuery/fulfilled',
      meta: {
        arg: { endpointName: 'getUser', originalArgs: '{object with 1 keys}', type: 'query' },
      },
    });
  });
});
