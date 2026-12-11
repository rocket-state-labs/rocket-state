import { describe, it, expect } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { describeStatus } from '../src/mcp/statusView';
import { callTool } from '../src/mcp/tools';
import type { WireBatch, WireEvent } from '../src/mcp/wire';

const SESSION = { id: 'session-1', name: 'Shop', startedAt: 0 };

/** A store that receives each list of events as one batch, numbered on from the last. */
function createStore() {
  const store = new EventStore(0);
  let nextNumber = 1;
  const receive = (events: WireEvent[], receivedAt = 1000, more: Partial<WireBatch> = {}) => {
    store.receive({ session: SESSION, first: nextNumber, events, ...more }, receivedAt);
    nextNumber += events.length;
  };
  return { store, receive };
}

const report = (identify: string, value: unknown, more: Partial<WireEvent> = {}): WireEvent => ({
  at: 0,
  source: 'useReport',
  identify,
  value,
  ...more,
});

const ending = (identify: string): WireEvent => ({
  at: 0,
  source: 'useState',
  identify,
  ended: true,
});

describe('a label whose report ended', () => {
  function createStoreWithAnEndedLabel() {
    const { store, receive } = createStore();
    receive([report('Filter', { text: 'tea' }), report('Cart', [])]);
    receive([ending('Filter')]);
    return { store, receive };
  }

  it('is no longer part of the state', async () => {
    const { store } = createStoreWithAnEndedLabel();

    expect((await callTool(store, 'get_state', {})).state).toEqual({ Cart: [] });
  });

  it('is said to have ended, and since which event, when get_state is asked for it', async () => {
    const { store } = createStoreWithAnEndedLabel();

    const result = await callTool(store, 'get_state', { path: 'Filter.text' });

    expect(result.ended).toBe(
      '"Filter" ended at event 3: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back.',
    );
  });

  it('is an event of its own that changed nothing', async () => {
    const { store } = createStoreWithAnEndedLabel();

    const listed = await callTool(store, 'list_events', { label: 'Filter' });

    expect(listed.events).toEqual([
      { id: 1, msSinceSessionStart: 0, type: 'useReport/Filter', changed: ['Filter'] },
      { id: 3, msSinceSessionStart: 0, type: 'useState/Filter', ended: true },
    ]);
  });

  it('is listed by status as ended', () => {
    const { store } = createStoreWithAnEndedLabel();

    const { labels } = describeStatus(store, 1000) as { labels: Array<Record<string, unknown>> };

    expect(labels.find((label) => label.label === 'Filter')).toEqual({
      label: 'Filter',
      source: 'useState',
      events: 2,
      msSinceLastChange: 0,
      warning:
        'Reported by useReport and useState: stores under one label overwrite each other. Give each a label of its own.',
      ended: 'at event 3: its report was stopped, and get_state no longer shows it',
    });
  });

  it('stays out of the state when the app sends its whole state again', async () => {
    const { store, receive } = createStoreWithAnEndedLabel();

    receive([], 1000, { state: { Filter: { text: 'tea' }, Cart: [] } });

    expect((await callTool(store, 'get_state', {})).state).toEqual({ Cart: [] });
  });

  it('is live again after a new report under it', async () => {
    const { store, receive } = createStoreWithAnEndedLabel();

    receive([report('Filter', { text: 'milk' })]);

    expect((await callTool(store, 'get_state', { path: 'Filter' })).state).toEqual({
      text: 'milk',
    });
    const { labels } = describeStatus(store) as { labels: Array<Record<string, unknown>> };
    expect(labels.find((label) => label.label === 'Filter')?.ended).toBeUndefined();
  });
});

describe('a report of a store that changed nothing', () => {
  it('is kept when it is the first of its label', async () => {
    const { store, receive } = createStore();
    receive([], 1000, { state: { Filter: 'tea' } });

    receive([report('Filter', 'tea')]);

    expect((await callTool(store, 'list_events', {})).events).toHaveLength(1);
  });

  it('is not stored, and is counted, when it names no action and no origin', async () => {
    const { store, receive } = createStore();
    receive([report('Filter', { text: 'tea' })]);

    receive([report('Filter', { text: 'tea' }), report('Filter', { text: 'tea' })]);

    expect((await callTool(store, 'list_events', {})).events).toHaveLength(1);
    expect(describeStatus(store).unchangedReportsNotStored).toBe(2);
  });

  it('is not counted as an event that never arrived', async () => {
    const { store, receive } = createStore();
    receive([report('Filter', 'tea')]);
    receive([report('Filter', 'tea'), report('Filter', 'milk')]);

    const listed = await callTool(store, 'list_events', {});

    expect(listed.notHeld).toBeUndefined();
    expect((listed.events as Array<{ id: number }>).map((event) => event.id)).toEqual([1, 3]);
  });

  it('is counted as no longer held once the events around it were let go of', async () => {
    const store = new EventStore(0);
    const session = { ...SESSION, lru: 2 };
    store.receive({
      session,
      first: 1,
      events: [
        report('Filter', 'tea'),
        report('Filter', 'tea'),
        report('Filter', 'milk'),
        report('Filter', 'coffee'),
      ],
    });

    const listed = await callTool(store, 'list_events', {});

    expect(listed.notHeld).toBe('2 events after the cursor are no longer held or never arrived');
  });

  it('does not wake wait_for_event', async () => {
    const { store, receive } = createStore();
    receive([report('Filter', 'tea')]);

    const waiting = callTool(store, 'wait_for_event', { timeoutMs: 30 });
    receive([report('Filter', 'tea')]);

    expect((await waiting).timedOut).toBe(true);
  });

  it('is kept when it names an action', async () => {
    const { store, receive } = createStore();
    receive([report('Shop', { count: 1 }, { source: 'redux' })]);

    receive([report('Shop', { count: 1 }, { source: 'redux', action: { type: 'noop' } })]);

    expect((await callTool(store, 'list_events', {})).events).toHaveLength(2);
  });

  it('is kept when it names an origin', async () => {
    const { store, receive } = createStore();
    receive([report('Filter', 'tea')]);

    receive([report('Filter', 'tea', { origin: 'SearchBox' })]);

    expect((await callTool(store, 'list_events', {})).events).toHaveLength(2);
  });

  it('is kept for a pod: a write that changed nothing is worth seeing', async () => {
    const { store, receive } = createStore();
    receive([report('Cart', 1, { source: 'pod' })]);

    receive([report('Cart', 1, { source: 'pod' })]);

    expect((await callTool(store, 'list_events', {})).events).toHaveLength(2);
  });

  it('is counted per label, with when the last one arrived', () => {
    const { store, receive } = createStore();
    receive([report('Filter', { text: 'tea' })], 1000);

    for (const receivedAt of [2000, 3000, 4000, 5000]) {
      receive([report('Filter', { text: 'tea' })], receivedAt);
    }

    const { labels } = describeStatus(store, 7000) as { labels: Array<Record<string, unknown>> };
    expect(labels[0]).toMatchObject({ label: 'Filter', events: 1 });
    expect(labels[0].unchangedRepeats).toBe(
      'Reported 4 more times with the same content since its last change, the last 2 s ago (not stored as events): a value made anew on every render, an unstable memo or dependency, reads like this',
    );
  });

  it('is counted again from nothing after the value really changes', () => {
    const { store, receive } = createStore();
    receive([report('Filter', 'tea'), report('Filter', 'tea'), report('Filter', 'tea')]);

    receive([report('Filter', 'milk')]);

    const { labels } = describeStatus(store) as { labels: Array<Record<string, unknown>> };
    expect(labels[0].unchangedRepeats).toBeUndefined();
    expect(describeStatus(store).unchangedReportsNotStored).toBe(2);
  });
});

describe('the labels status lists', () => {
  it('come most recently changed first, each with its source and event count', () => {
    const { store, receive } = createStore();
    receive([report('Old', 1, { source: 'zustand' })], 1000);
    receive([report('New', 1, { source: 'jotai' })], 4000);

    const { labels } = describeStatus(store, 5000) as { labels: unknown[] };

    expect(labels).toEqual([
      { label: 'New', source: 'jotai', events: 1, msSinceLastChange: 1000 },
      { label: 'Old', source: 'zustand', events: 1, msSinceLastChange: 4000 },
    ]);
  });

  it('include a label known only from the state the app sent', () => {
    const { store, receive } = createStore();

    receive([], 1000, { state: { Greeting: 'hello' } });

    expect(describeStatus(store).labels).toEqual([{ label: 'Greeting', events: 0 }]);
  });

  it('are twenty at most, with a count of the rest', () => {
    const { store, receive } = createStore();

    receive(Array.from({ length: 25 }, (_item, index) => report(`Label ${index}`, index)));

    const status = describeStatus(store);
    expect(status.labels).toHaveLength(20);
    expect(status.moreLabels).toBe(5);
  });

  it('warn when two sources report under one label', () => {
    const { store, receive } = createStore();

    receive([report('Cart', 1, { source: 'redux' }), report('Cart', 2, { source: 'zustand' })]);

    const { labels } = describeStatus(store) as { labels: Array<Record<string, unknown>> };
    expect(labels[0].warning).toBe(
      'Reported by redux and zustand: stores under one label overwrite each other. Give each a label of its own.',
    );
  });

  it('are forgotten when another session begins', () => {
    const { store, receive } = createStore();
    receive([report('Cart', 1)]);

    store.receive({ session: { ...SESSION, id: 'session-2' }, first: 1, events: [], state: {} });

    expect(describeStatus(store).labels).toEqual([]);
  });
});

describe('a path whose label has a dot in it, typed without quotes', () => {
  it('is read with the longest label it begins with', async () => {
    const { store, receive } = createStore();
    receive([report('app.config', { theme: 'light' }), report('app.config.theme', 'dark')]);

    expect((await callTool(store, 'get_state', { path: 'app.config.theme' })).state).toBe('dark');
  });
});

describe('a path that names nothing', () => {
  it('is answered with the first twenty labels, and how many more there are', async () => {
    const { store, receive } = createStore();
    receive(Array.from({ length: 25 }, (_item, index) => report(`Label${index}`, index)));

    await expect(callTool(store, 'get_state', { path: 'Basket' })).rejects.toThrow(
      /^Nothing at "Basket"\. Labels: Label0, .*, Label19 and 5 more$/,
    );
  });

  it('is answered with no labels yet when the app has reported none', async () => {
    const { store, receive } = createStore();
    receive([]);

    await expect(callTool(store, 'get_state', { path: 'Basket' })).rejects.toThrow(
      'Nothing at "Basket". Labels: none yet',
    );
  });
});
