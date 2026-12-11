import { afterEach, describe, it, expect, vi } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import { EVENT_SOURCES } from '../src/mcp/eventFilters';
import { ADAPTER_SOURCES, type WireEvent } from '../src/mcp/wire';

const SESSION = { id: 'session-1', name: 'Shop', startedAt: 0 };

/** A store that receives each list of events as one batch, numbered on from the last. */
function createStore() {
  const store = new EventStore(0);
  let nextNumber = 1;
  const receive = (events: WireEvent[]) => {
    store.receive({ session: SESSION, first: nextNumber, events });
    nextNumber += events.length;
  };
  return { store, receive };
}

/** A click that adds to a cart in Redux, a request in RTK Query, a timer, and a reaction. */
function createStoreAfterAClick() {
  const { store, receive } = createStore();
  receive([
    {
      at: 1,
      source: 'redux',
      identify: 'Shop',
      action: { type: 'cart/added', payload: 7 },
      value: { cart: { items: [7] }, user: { name: 'Ada' } },
    },
    {
      at: 2,
      source: 'redux',
      identify: 'Shop',
      action: { type: 'api/executeQuery/pending', meta: { arg: { endpointName: 'getCart' } } },
      value: { cart: { items: [7] }, user: { name: 'Ada' }, loading: true },
    },
    { at: 3, source: 'zustand', identify: 'Clock', action: 'tick', value: { now: 3 } },
    { at: 4, source: 'satellite', identify: 'SaveCart', triggeredBy: ['Shop.cart.items'] },
    { at: 5, source: 'broadcast', identify: 'checkout started', action: { cartId: 'c1' } },
  ]);
  return { store, receive };
}

async function typesOf(store: EventStore, toolArguments: Record<string, unknown>) {
  const listed = await callTool(store, 'list_events', toolArguments);
  return (listed.events as Array<{ type: string }>).map((event) => event.type);
}

describe('the filters of list_events', () => {
  it('take the events of one source', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { source: 'zustand' })).toEqual(['zustand/Clock']);
  });

  it('take the events of any of several sources', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { source: ['zustand', 'broadcast'] })).toEqual([
      'zustand/Clock',
      'broadcast/checkout started',
    ]);
  });

  it('refuse a source that does not exist, and list those that do', async () => {
    const { store } = createStoreAfterAClick();

    await expect(callTool(store, 'list_events', { source: 'vuex' })).rejects.toThrow(
      '"source" "vuex" is no source. The sources: pod, computedPod',
    );
  });

  it('know every source an adapter reports under, so none of them is refused', () => {
    expect(ADAPTER_SOURCES.filter((source) => !EVENT_SOURCES.includes(source))).toEqual([]);
  });

  it('take the events of one label, exactly', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { label: 'Shop' })).toEqual(['redux/Shop', 'redux/Shop']);
    expect(await typesOf(store, { label: 'Sho' })).toEqual([]);
  });

  it('take the events that changed something below a path, or were triggered there', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { path: 'Shop.cart' })).toEqual([
      'redux/Shop',
      'satellite/SaveCart',
    ]);
  });

  it('take a change of the whole value as one that touched every path inside it', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { path: 'Clock.now' })).toEqual(['zustand/Clock']);
  });

  it('read a path however it is written', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { path: 'Shop.cart.items.0' })).toEqual([
      'redux/Shop',
      'satellite/SaveCart',
    ]);
  });

  it('take the events whose action type holds a text, in any case', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { action: 'PENDING' })).toEqual(['redux/Shop']);
    expect(await typesOf(store, { action: 'tick' })).toEqual(['zustand/Clock']);
  });

  it('take only what meets every filter given', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { label: 'Shop', action: 'cart/' })).toEqual(['redux/Shop']);
  });

  it('leave out what "except" names', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { except: { action: 'tick', label: 'SaveCart' } })).toEqual([
      'redux/Shop',
      'redux/Shop',
      'broadcast/checkout started',
    ]);
  });

  it('leave out the sources and paths "except" names', async () => {
    const { store } = createStoreAfterAClick();

    expect(await typesOf(store, { except: { source: 'redux', path: 'Clock' } })).toEqual([
      'satellite/SaveCart',
      'broadcast/checkout started',
    ]);
  });

  it('take an event whose changes were too many to list as one that may have touched any path of its label', async () => {
    const { store, receive } = createStore();
    const list = (offset: number) => Array.from({ length: 30 }, (_item, index) => index + offset);
    receive([
      { at: 1, source: 'zustand', identify: 'Grid', value: { cells: list(0) } },
      { at: 2, source: 'zustand', identify: 'Grid', value: { cells: [-1, ...list(1)] } },
      { at: 3, source: 'zustand', identify: 'Grid', value: { cells: list(0.5) } },
    ]);

    const listed = await callTool(store, 'list_events', { path: 'Grid.rows' });

    // (The first report changed the whole of it; the second, one cell)
    expect((listed.events as Array<{ id: number }>).map((event) => event.id)).toEqual([1, 3]);
  });

  it('read a step into a Map as the tools write it', async () => {
    const { store, receive } = createStore();
    const users = (name: string) => ({ __type: 'Map', value: [['u1', { name }]] });
    receive([
      { at: 1, source: 'valtio', identify: 'Users', value: users('Ada') },
      { at: 2, source: 'valtio', identify: 'Users', value: users('Bea') },
    ]);

    const listed = await callTool(store, 'list_events', { since: '1-1', path: 'Users.get("u1")' });

    expect(listed.events).toHaveLength(1);
  });

  it('pass over a trigger that is no path', async () => {
    const { store, receive } = createStore();
    receive([{ at: 1, source: 'satellite', identify: 'Odd', triggeredBy: ['Rollout["eu'] }]);

    expect(await typesOf(store, { path: 'Rollout' })).toEqual([]);
  });

  it('refuse what is no path', async () => {
    const { store } = createStoreAfterAClick();

    await expect(callTool(store, 'list_events', { path: 'Shop["cart' })).rejects.toThrow(
      '"path" "Shop["cart" is no path',
    );
  });

  it('refuse an empty list', async () => {
    const { store } = createStoreAfterAClick();

    await expect(callTool(store, 'list_events', { label: [] })).rejects.toThrow(
      '"label" must be a string, or a list of strings, none empty',
    );
  });

  it('refuse an "except" that is not an object', async () => {
    const { store } = createStoreAfterAClick();

    await expect(callTool(store, 'list_events', { except: 'tick' })).rejects.toThrow(
      '"except" must be an object of source, label, path, action',
    );
  });
});

describe('the filters of wait_for_event', () => {
  it('wait for the event that finishes a request', async () => {
    const { store, receive } = createStoreAfterAClick();
    const mark = (await callTool(store, 'status', {})).cursor;

    const waiting = callTool(store, 'wait_for_event', { since: mark, action: 'fulfilled' });
    receive([{ at: 6, source: 'zustand', identify: 'Clock', action: 'tick', value: { now: 6 } }]);
    receive([
      {
        at: 7,
        source: 'redux',
        identify: 'Shop',
        action: { type: 'api/executeQuery/fulfilled' },
        value: { cart: { items: [7] }, user: { name: 'Ada' }, loading: false },
      },
    ]);

    const types = ((await waiting).events as Array<{ type: string; id: number }>).map(
      (event) => event.id,
    );
    expect(types).toEqual([7]);
  });

  it('say on a timeout how many events arrived that the filters left out', async () => {
    const { store, receive } = createStoreAfterAClick();
    const mark = (await callTool(store, 'status', {})).cursor;
    receive([{ at: 6, source: 'zustand', identify: 'Clock', action: 'tick', value: { now: 6 } }]);

    const result = await callTool(store, 'wait_for_event', {
      since: mark,
      label: 'Shop',
      timeoutMs: 0,
    });

    expect(result.timedOut).toBe(true);
    expect(result.notMatching).toBe(
      '1 events arrived after the cursor that the filters left out: the app did act',
    );
  });

  it('say nothing of other events when none arrived', async () => {
    const { store } = createStoreAfterAClick();

    const result = await callTool(store, 'wait_for_event', { label: 'Shop', timeoutMs: 0 });

    expect(result.notMatching).toBeUndefined();
  });
});

describe('settleMs of wait_for_event', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const tick = (at: number): WireEvent => ({
    at,
    source: 'zustand',
    identify: 'Clock',
    value: { now: at },
  });

  it('keeps collecting while events follow each other closely, and returns them together', async () => {
    vi.useFakeTimers();
    const { store, receive } = createStore();
    receive([tick(1)]);

    const waiting = callTool(store, 'wait_for_event', { since: '1-1', settleMs: 200 });
    receive([tick(2)]);
    await vi.advanceTimersByTimeAsync(150);
    receive([tick(3)]);
    await vi.advanceTimersByTimeAsync(150);
    receive([tick(4)]);
    await vi.advanceTimersByTimeAsync(250);

    const ids = ((await waiting).events as Array<{ id: number }>).map((event) => event.id);
    expect(ids).toEqual([2, 3, 4]);
  });

  it('stops collecting once that long has passed with no event', async () => {
    vi.useFakeTimers();
    const { store, receive } = createStore();
    receive([tick(1)]);

    const waiting = callTool(store, 'wait_for_event', { since: '1-1', settleMs: 100 });
    receive([tick(2)]);
    await vi.advanceTimersByTimeAsync(150);
    receive([tick(3)]);

    const ids = ((await waiting).events as Array<{ id: number }>).map((event) => event.id);
    expect(ids).toEqual([2]);
  });

  it('stops collecting when the page is full', async () => {
    vi.useFakeTimers();
    const { store, receive } = createStore();
    receive([tick(1)]);

    const waiting = callTool(store, 'wait_for_event', { since: '1-1', settleMs: 10_000 });
    receive(Array.from({ length: 25 }, (_item, index) => tick(index + 2)));

    const result = await waiting;
    expect(result.events).toHaveLength(20);
    expect(result.hasMore).toBe(true);
  });

  it('ends with the whole call, thirty seconds after it began', async () => {
    vi.useFakeTimers();
    const { store, receive } = createStore();
    receive([tick(1)]);

    const waiting = callTool(store, 'wait_for_event', {
      since: '1-1',
      timeoutMs: 29_990,
      settleMs: 10_000,
    });
    await vi.advanceTimersByTimeAsync(29_980);
    receive([tick(2)]);
    await vi.advanceTimersByTimeAsync(20);

    const ids = ((await waiting).events as Array<{ id: number }>).map((event) => event.id);
    expect(ids).toEqual([2]);
  });
});
