import { describe, it, expect } from 'vitest';
import { boundValue } from '../src/mcp/bounded';
import { readPath, splitPath } from '../src/mcp/paths';
import { findChanges } from '../src/mcp/changes';
import { EventStore, type EventQuery } from '../src/mcp/eventStore';
import type { WireBatch, WireEvent } from '../src/mcp/wire';

function podEvent(identify: string, value: unknown, more: Partial<WireEvent> = {}): WireEvent {
  return { at: 1000, source: 'pod', identify, value, ...more };
}

function batch(first: number, events: WireEvent[], more: Partial<WireBatch> = {}): WireBatch {
  return { session: { id: 'session-1', name: 'App', startedAt: 900 }, first, events, ...more };
}

const everything = (store: EventStore, more: Partial<EventQuery> = {}): EventQuery => ({
  sessionNumber: store.sessionNumber,
  afterId: 0,
  limit: 100,
  ...more,
});

describe('findChanges()', () => {
  it('finds nothing between two equal values', () => {
    expect(findChanges('Cart', { items: [1, { a: 1 }] }, { items: [1, { a: 1 }] })).toEqual({
      changes: [],
      moreChanges: 0,
    });
  });

  it('names the path of a changed leaf, with the value before and after', () => {
    const before = { items: [{ qty: 1 }, { qty: 2 }], total: 3 };
    const after = { items: [{ qty: 1 }, { qty: 5 }], total: 6 };

    expect(findChanges('Cart', before, after).changes).toEqual([
      { path: 'Cart.items[1].qty', before: 2, after: 5 },
      { path: 'Cart.total', before: 3, after: 6 },
    ]);
  });

  it('reports an added key and item without a value before, and a removed one without a value after', () => {
    const before = { items: ['a', 'b'], old: true };
    const after = { items: ['a', 'b', 'c'], fresh: 1 };

    expect(findChanges('State', before, after).changes).toEqual([
      { path: 'State.items[2]', after: 'c' },
      { path: 'State.old', before: true },
      { path: 'State.fresh', after: 1 },
    ]);
  });

  it('reports a value of another kind as one change at its own path', () => {
    expect(findChanges('State', { list: [1] }, { list: { a: 1 } }).changes).toEqual([
      { path: 'State.list', before: [1], after: { a: 1 } },
    ]);
  });

  it('reports the whole value of something seen for the first time', () => {
    expect(findChanges('Cart', undefined, { items: [] }).changes).toEqual([
      { path: 'Cart', after: { items: [] } },
    ]);
  });

  it('keeps twenty changes and counts the rest', () => {
    const before = Array.from({ length: 30 }, () => 0);
    const after = Array.from({ length: 30 }, () => 1);

    const { changes, moreChanges } = findChanges('Row', before, after);

    expect(changes).toHaveLength(20);
    expect(moreChanges).toBe(10);
  });
});

describe('boundValue()', () => {
  it('leaves a small value as it is', () => {
    const value = { name: 'Ada', tags: ['a'], n: 1, ok: true, none: null };

    expect(boundValue(value, 4)).toEqual(value);
  });

  it('sums up what lies deeper than the depth', () => {
    const value = { user: { name: 'Ada', roles: ['a', 'b'] }, count: 1 };

    expect(boundValue(value, 1)).toEqual({ user: '{object with 2 keys}', count: 1 });
    expect(boundValue(value, 0)).toBe('{object with 2 keys}');
    expect(boundValue([1, 2, 3], 0)).toBe('[list of 3]');
  });

  it('cuts a long list and says how many items were left out', () => {
    const shown = boundValue(
      Array.from({ length: 25 }, (_unused, index) => index),
      2,
    ) as unknown[];

    expect(shown).toHaveLength(21);
    expect(shown[20]).toBe('… (+5 more items)');
  });

  it('cuts a wide object and says how many keys were left out', () => {
    const wide = Object.fromEntries(
      Array.from({ length: 45 }, (_unused, index) => [`k${index}`, index]),
    );

    const shown = boundValue(wide, 2) as Record<string, unknown>;

    expect(Object.keys(shown)).toHaveLength(41);
    expect(shown['…']).toBe('+5 more keys');
  });

  it('cuts a long string and says how many characters were left out', () => {
    const shown = boundValue('x'.repeat(310), 2) as string;

    expect(shown.startsWith('x'.repeat(300))).toBe(true);
    expect(shown.endsWith('… (+10 characters)')).toBe(true);
  });
});

describe('readPath()', () => {
  const state = { Cart: { items: [{ qty: 1 }, { qty: 2 }] } };

  it('reads a position written with brackets or with a dot', () => {
    expect(splitPath('Cart.items[1].qty')).toEqual(['Cart', 'items', '1', 'qty']);
    expect(readPath(state, 'Cart.items[1].qty')).toEqual({ wasFound: true, value: 2 });
    expect(readPath(state, 'Cart.items.0')).toEqual({ wasFound: true, value: { qty: 1 } });
  });

  it('says so when a step of the path does not exist', () => {
    expect(readPath(state, 'Cart.total')).toEqual({ wasFound: false, value: undefined });
    expect(readPath(state, 'Cart.items[0].qty.deeper')).toEqual({
      wasFound: false,
      value: undefined,
    });
  });

  it('does not find what an object only inherits', () => {
    expect(readPath(state, 'Cart.toString').wasFound).toBe(false);
  });
});

describe('EventStore', () => {
  describe('receive()', () => {
    it('keeps each event with its number, its type, and the paths it changed', () => {
      const store = new EventStore(0);

      store.receive(batch(1, [podEvent('Cart', { items: 1 }), podEvent('Cart', { items: 2 })]));

      expect(store.events.map((event) => [event.id, event.type])).toEqual([
        [1, 'pod/Cart'],
        [2, 'pod/Cart'],
      ]);
      expect(store.events[0].changes).toEqual([{ path: 'Cart', after: { items: 1 } }]);
      expect(store.events[1].changes).toEqual([{ path: 'Cart.items', before: 1, after: 2 }]);
      expect(store.state.get('Cart')).toEqual({ items: 2 });
      expect(store.lastEventId).toBe(2);
    });

    it('keeps a reaction as an event and leaves the state as it was', () => {
      const store = new EventStore(0);
      const reaction: WireEvent = {
        at: 1000,
        source: 'satellite',
        identify: 'Save',
        triggeredBy: ['Cart.items'],
      };

      store.receive(batch(1, [reaction]));

      expect(store.events[0]).toMatchObject({ type: 'satellite/Save', changes: [] });
      expect(store.state.size).toBe(0);
    });

    it('takes the state a batch carries as the whole state', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [podEvent('Old', 1)]));

      store.receive(batch(2, [podEvent('Cart', 1)], { state: { Cart: 1, User: 'Ada' } }));

      expect(Object.fromEntries(store.state)).toEqual({ Cart: 1, User: 'Ada' });
    });

    it('counts the events that never arrived, by the numbers of those that did', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [podEvent('Cart', 1)]));

      store.receive(batch(5, [podEvent('Cart', 2)]));

      expect(store.missedCount).toBe(3);
      expect(store.events.map((event) => event.id)).toEqual([1, 5]);
    });

    it('drops the oldest events beyond the limit the session asked for', () => {
      const store = new EventStore(0);
      const events = [1, 2, 3, 4, 5].map((value) => podEvent('Count', value));

      store.receive(batch(1, events, { session: { id: 's', name: 'App', startedAt: 0, lru: 3 } }));

      expect(store.eventLimit).toBe(3);
      expect(store.events.map((event) => event.id)).toEqual([3, 4, 5]);
      expect(store.droppedCount).toBe(2);
      expect(store.state.get('Count')).toBe(5);
    });

    it('keeps a hundred events when the limit asked for is no whole number above zero', () => {
      const store = new EventStore(0);

      store.receive(batch(1, [], { session: { id: 's', name: 'App', startedAt: 0, lru: 0 } }));

      expect(store.eventLimit).toBe(100);
    });

    it('starts afresh when a batch of another session arrives', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [podEvent('Cart', 1), podEvent('User', 'Ada')]));
      store.receive(batch(9, [podEvent('Cart', 2)]));

      store.receive(
        batch(1, [podEvent('Theme', 'dark')], {
          session: { id: 'session-2', name: 'App', startedAt: 5000 },
        }),
      );

      expect(store.sessionNumber).toBe(2);
      expect(store.events.map((event) => event.type)).toEqual(['pod/Theme']);
      expect(Object.fromEntries(store.state)).toEqual({ Theme: 'dark' });
      expect(store.missedCount).toBe(0);
      expect(store.droppedCount).toBe(0);
    });

    const north = { id: 'north', name: 'North warehouse', startedAt: 100 };
    const south = { id: 'south', name: 'South warehouse', startedAt: 200 };

    it('keeps the session in progress when a session it replaced comes back without its state', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [], { session: north, state: {} }));
      store.receive(batch(1, [podEvent('Picked', 3)], { session: south, state: { Picked: 3 } }));

      // A request of North, made before it was disabled, that arrives late
      const wantsState = store.receive(batch(1, [podEvent('Stock', 12)], { session: north }));

      expect(wantsState).toBe(true);
      expect(store.session?.name).toBe('South warehouse');
      expect(Object.fromEntries(store.state)).toEqual({ Picked: 3 });
      expect(store.events.map((event) => event.type)).toEqual(['pod/Picked']);
    });

    it('lets a session it replaced take over again with its state, and keeps the reports it held', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [], { session: north, state: {} }));
      store.receive(batch(1, [podEvent('Picked', 3)], { session: south, state: {} }));
      store.receive(batch(1, [podEvent('Stock', 12)], { session: north }));

      // North is a tab that still runs: it answers the 409 with its whole state
      const wantsState = store.receive(
        batch(2, [podEvent('Stock', 13)], { session: north, state: { Stock: 13 } }),
      );

      expect(wantsState).toBe(false);
      expect(store.session?.name).toBe('North warehouse');
      expect(Object.fromEntries(store.state)).toEqual({ Stock: 13 });
      expect(store.events.map((event) => event.value)).toEqual([12, 13]);
      expect(store.missedCount).toBe(0);
    });

    it('keeps a held batch when another session takes over first', () => {
      const store = new EventStore(0);
      store.receive(batch(1, [], { session: north, state: {} }));
      store.receive(batch(1, [], { session: south, state: {} }));
      store.receive(batch(1, [podEvent('Stock', 12)], { session: north }));
      store.receive(batch(1, [], { session: { ...north, id: 'east' }, state: {} }));

      store.receive(batch(2, [], { session: north, state: { Stock: 12 } }));

      expect(store.events.map((event) => event.value)).toEqual([12]);
      expect(store.missedCount).toBe(0);
    });

    it('remembers the last hundred sessions it saw replaced', () => {
      const store = new EventStore(0);
      for (let number = 0; number <= 101; number++) {
        store.receive(batch(1, [], { session: { ...north, id: `tab-${number}` }, state: {} }));
      }

      // The oldest one is forgotten, and takes over as a session never seen
      store.receive(batch(1, [podEvent('Stock', 1)], { session: { ...north, id: 'tab-0' } }));
      store.receive(batch(1, [podEvent('Stock', 2)], { session: { ...north, id: 'tab-2' } }));

      expect(store.session?.id).toBe('tab-0');
      expect(Object.fromEntries(store.state)).toEqual({ Stock: 1 });
    });

    it('refuses a body that is not a batch', () => {
      const store = new EventStore(0);

      expect(() => store.receive({ events: 'no' })).toThrow('not a batch');
      expect(() => store.receive(null)).toThrow('not a batch');
      expect(() => store.receive('text')).toThrow('not a batch');
      expect(store.session).toBeUndefined();
    });
  });

  describe('findEvents()', () => {
    function createStore() {
      const store = new EventStore(0);
      store.receive(
        batch(1, [
          podEvent('Cart', 1, { origin: 'AddButton' }),
          { at: 1001, source: 'satellite', identify: 'SaveCart', triggeredBy: ['Cart'] },
          podEvent('User', 'Ada'),
        ]),
      );
      return store;
    }

    it('returns the events after an id, oldest first', () => {
      const store = createStore();

      expect(store.findEvents(everything(store, { afterId: 1 })).map((event) => event.id)).toEqual([
        2, 3,
      ]);
    });

    it('returns at most as many as asked for', () => {
      const store = createStore();

      expect(store.findEvents(everything(store, { limit: 2 })).map((event) => event.id)).toEqual([
        1, 2,
      ]);
    });

    it('matches part of a type or of an origin, in any case', () => {
      const store = createStore();

      expect(
        store.findEvents(everything(store, { match: 'cart' })).map((event) => event.id),
      ).toEqual([1, 2]);
      expect(
        store.findEvents(everything(store, { match: 'addbutton' })).map((event) => event.id),
      ).toEqual([1]);
      expect(
        store.findEvents(everything(store, { match: 'satellite/' })).map((event) => event.id),
      ).toEqual([2]);
      expect(store.findEvents(everything(store, { match: '' }))).toHaveLength(3);
    });

    it('takes an id of a session that is over as "before everything"', () => {
      const store = createStore();

      const found = store.findEvents({ sessionNumber: 0, afterId: 50, limit: 100 });

      expect(found.map((event) => event.id)).toEqual([1, 2, 3]);
    });

    it('finds one event by its id', () => {
      const store = createStore();

      expect(store.findEvent(2)?.type).toBe('satellite/SaveCart');
      expect(store.findEvent(9)).toBeUndefined();
    });
  });

  describe('countNotHeld()', () => {
    it('counts the events after an id that were dropped', () => {
      const store = new EventStore(0);
      const events = [1, 2, 3, 4, 5].map((value) => podEvent('Count', value));
      store.receive(batch(1, events, { session: { id: 's', name: 'App', startedAt: 0, lru: 2 } }));

      expect(store.countNotHeld(everything(store))).toBe(3);
      expect(store.countNotHeld(everything(store, { afterId: 3 }))).toBe(0);
    });

    it('is zero for a store without events', () => {
      const store = new EventStore(0);

      expect(store.countNotHeld(everything(store))).toBe(0);
    });
  });

  describe('waitForEvents()', () => {
    it('resolves at once when an event after the id is already there', async () => {
      const store = new EventStore(0);
      store.receive(batch(1, [podEvent('Cart', 1)]));

      const found = await store.waitForEvents(everything(store), 10_000);

      expect(found.map((event) => event.id)).toEqual([1]);
    });

    it('resolves when a matching event arrives, with the events that came with it', async () => {
      const store = new EventStore(0);
      store.receive(batch(1, [podEvent('Cart', 1)]));
      const waiting = store.waitForEvents(everything(store, { afterId: 1, match: 'User' }), 10_000);

      store.receive(batch(2, [podEvent('Cart', 2)]));
      store.receive(batch(3, [podEvent('User', 'Ada'), podEvent('User', 'Grace')]));

      expect((await waiting).map((event) => event.id)).toEqual([3, 4]);
    });

    it('resolves with nothing when the time is up', async () => {
      const store = new EventStore(0);

      expect(await store.waitForEvents(everything(store), 5)).toEqual([]);
    });

    it('resolves with nothing when the caller gives up', async () => {
      const store = new EventStore(0);
      const caller = new AbortController();
      const waiting = store.waitForEvents(everything(store), 10_000, caller.signal);

      caller.abort();

      expect(await waiting).toEqual([]);
    });

    it('sees the first event of a session that started while it waited', async () => {
      const store = new EventStore(0);
      const waiting = store.waitForEvents(everything(store), 10_000);

      store.receive(batch(1, [podEvent('Cart', 1)]));

      expect((await waiting).map((event) => event.type)).toEqual(['pod/Cart']);
    });
  });
});
