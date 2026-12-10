import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, restorePods } from '../src';
import { reducerPod } from '../src/reducer';
import { noteStateObjects } from '../src/reducer/stateObjects';
import { reuseUnchangedParts } from '../src/reducer/structuralDiff';
import { getPodNode } from '../src/handle';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import type { InstrumentationEvent } from '../src/types';

type CounterAction =
  { type: 'increment' } | { type: 'decrement' } | { type: 'set'; payload: number };

function counterReducer(state: { count: number }, action: CounterAction): { count: number } {
  switch (action.type) {
    case 'increment':
      return { count: state.count + 1 };
    case 'decrement':
      return { count: state.count - 1 };
    case 'set':
      return { count: action.payload };
    default:
      return state;
  }
}

/** A reducer pod whose action is the whole next state, for exercising the structural diff. */
function replacingReducerPod<State>(initialState: State) {
  return reducerPod<State, State>((_state, nextState) => nextState, initialState);
}

/** Collects every instrumentation event emitted while the test runs. */
function recordInstrumentationEvents(): InstrumentationEvent[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => {
    events.push(event);
  });
  return events;
}

describe('reducerPod()', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('reading state', () => {
    it('exposes the initial state through get() and child pods', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });

      expect(counter$.get()).toEqual({ count: 0 });
      expect(counter$.count.get()).toBe(0);
      expect(counter$.count.peek()).toBe(0);
    });

    it('supports a primitive state', () => {
      const total$ = reducerPod((total: number, amount: number) => total + amount, 0);

      total$.dispatch(() => 5);
      total$.dispatch(() => 2);

      expect(total$.get()).toBe(7);
    });

    it('returns a deep copy from snapshot()', () => {
      const settings$ = replacingReducerPod({ theme: { mode: 'dark' } });

      const snapshot = settings$.snapshot();

      expect(snapshot).toEqual({ theme: { mode: 'dark' } });
      expect(snapshot.theme).not.toBe(settings$.theme.peek());
    });
  });

  describe('dispatch()', () => {
    it('updates the state through the reducer', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });

      counter$.dispatch((type) => ({ type: type.increment }));
      counter$.dispatch((type) => ({ type: type.increment }));
      counter$.dispatch((type) => ({ type: type.decrement }));
      expect(counter$.count.get()).toBe(1);

      counter$.dispatch((type) => ({ type: type.set, payload: 10 }));
      expect(counter$.count.get()).toBe(10);
    });

    it('runs a satellite reading two changed leaves once per dispatch', () => {
      const position$ = replacingReducerPod({ x: 0, y: 0 });
      const observedPositions: string[] = [];

      satellite(() => {
        observedPositions.push(`${position$.x.get()},${position$.y.get()}`);
      });
      position$.dispatch(() => ({ x: 1, y: 2 }));

      expect(observedPositions).toEqual(['0,0', '1,2']);
    });

    it('does not notify anyone when the reducer returns the same state', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      const rootListener = vi.fn();
      counter$.onChange(rootListener);

      counter$.dispatch(() => ({ type: 'unknown' }) as unknown as CounterAction);

      expect(rootListener).not.toHaveBeenCalled();
    });

    it('delivers changes to onChange listeners with the previous value', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      const countListener = vi.fn();
      counter$.count.onChange(countListener);

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(countListener).toHaveBeenCalledTimes(1);
      expect(countListener).toHaveBeenCalledWith(1, 0);
    });

    it('is returned to its initial state by restorePods()', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      counter$.dispatch((type) => ({ type: type.set, payload: 4 }));

      restorePods();

      expect(counter$.count.get()).toBe(0);
    });

    it('is kept by restorePods({ except: [reducerPod] })', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      counter$.dispatch((type) => ({ type: type.set, payload: 4 }));

      restorePods({ except: [counter$] });

      expect(counter$.count.get()).toBe(4);
    });

    it('is reset by restorePods({ only: [reducerPod] })', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      const untouched$ = pod(1);
      counter$.dispatch((type) => ({ type: type.set, payload: 4 }));
      untouched$.set(2);

      restorePods({ only: [counter$] });

      expect(counter$.count.get()).toBe(0);
      expect(untouched$.get()).toBe(2);
    });
  });

  describe('structural leaf diffing', () => {
    it('does not notify an unchanged sibling leaf, even inside a brand-new object', () => {
      const profile$ = replacingReducerPod({ user: { name: 'Ada', age: 36 } });
      const ageReader = vi.fn();
      const nameReader = vi.fn();
      satellite(() => ageReader(profile$.user.age.get()));
      satellite(() => nameReader(profile$.user.name.get()));

      profile$.dispatch(() => ({ user: { name: 'Grace', age: 36 } }));

      expect(ageReader).toHaveBeenCalledTimes(1);
      expect(nameReader).toHaveBeenCalledTimes(2);
    });

    it('keeps the reference of an untouched branch', () => {
      const app$ = replacingReducerPod({
        settings: { theme: 'dark' },
        session: { token: 'a' },
      });
      const settingsBefore = app$.settings.get();

      app$.dispatch(() => ({ settings: { theme: 'dark' }, session: { token: 'b' } }));

      expect(app$.settings.get()).toBe(settingsBefore);
      expect(app$.session.token.get()).toBe('b');
    });

    it('diffs arrays of the same length index by index', () => {
      const list$ = replacingReducerPod([{ label: 'a' }, { label: 'b' }]);
      const firstItemBefore = list$[0].get();
      const firstReader = vi.fn();
      satellite(() => firstReader(list$[0].get()));

      list$.dispatch(() => [{ label: 'a' }, { label: 'changed' }]);

      expect(firstReader).toHaveBeenCalledTimes(1);
      expect(list$[0].get()).toBe(firstItemBefore);
      expect(list$[1].label.get()).toBe('changed');
    });

    it('replaces an array whose length changed', () => {
      const tags$ = replacingReducerPod(['a', 'b']);
      const nextTags = ['a', 'b', 'c'];

      tags$.dispatch(() => nextTags);

      // (A copy: an object the reducer made is never the object the state holds)
      expect(tags$.get()).toEqual(nextTags);
      expect(tags$.get()).not.toBe(nextTags);
      expect(tags$.length.get()).toBe(3);
    });

    it('replaces an object whose keys were added', () => {
      const flags$ = replacingReducerPod({ first: true } as Record<string, boolean>);
      const nextFlags = { first: true, second: true };

      flags$.dispatch(() => nextFlags);

      expect(flags$.get()).toEqual(nextFlags);
      expect(flags$.second.get()).toBe(true);
    });

    it('replaces an object whose keys were swapped for others', () => {
      const flags$ = replacingReducerPod({ first: true } as Record<string, boolean>);
      const nextFlags = { second: true };

      flags$.dispatch(() => nextFlags);

      expect(flags$.get()).toEqual(nextFlags);
      expect(flags$.first.get()).toBeUndefined();
    });

    it('replaces a level whose type changed', () => {
      const shape$ = replacingReducerPod({ value: { nested: 1 } as unknown });

      shape$.dispatch(() => ({ value: 'text' }));
      expect(shape$.value.get()).toBe('text');

      shape$.dispatch(() => ({ value: null }));
      expect(shape$.value.get()).toBeNull();

      const nextArray = [1];
      shape$.dispatch(() => ({ value: nextArray }));
      expect(shape$.value.get()).toEqual(nextArray);

      const nextObject = { 0: 1 };
      shape$.dispatch(() => ({ value: nextObject }));
      expect(shape$.value.get()).toEqual(nextObject);
      expect(Array.isArray(shape$.value.get())).toBe(false);
    });

    it('keeps a record shared that the reducer shares between two places that held two', () => {
      const overview$ = replacingReducerPod({
        highlighted: { sku: 'boot', stock: 1 },
        rows: [{ sku: 'boot', stock: 1 }],
      });
      const sharedSeen: boolean[] = [];
      satellite(() => {
        const view = overview$.get();
        sharedSeen.push(view.highlighted === view.rows[0]);
      });
      const updated = { sku: 'boot', stock: 2 };

      overview$.dispatch(() => ({ highlighted: updated, rows: [updated] }));

      expect(sharedSeen).toEqual([false, true]);
      expect(overview$.rows[0].stock.get()).toBe(2);
    });

    it('stores a record of the state as it is in a second place the reducer puts it', () => {
      const original = { sku: 'boot', stock: 1 };
      const overview$ = replacingReducerPod({
        highlighted: original,
        rows: [{ sku: 'boot', stock: 1 }],
      });

      overview$.dispatch(() => ({ highlighted: original, rows: [original] }));

      expect(overview$.rows[0].get()).toBe(original);
      expect(overview$.highlighted.get()).toBe(original);
    });

    it('knows the objects of the state it was created with again after a reset', () => {
      const original = { sku: 'boot', stock: 1 };
      const overview$ = replacingReducerPod({ highlighted: original, rows: [original] });
      overview$.dispatch(() => ({ highlighted: { sku: 'shoe', stock: 3 }, rows: [] }));
      restorePods();

      overview$.dispatch(() => ({ highlighted: original, rows: [original, original] }));

      expect(overview$.rows.get()).toEqual([original, original]);
      expect(overview$.rows[1].get()).toBe(original);
    });

    it('wakes no reader of a row that a longer list still has', () => {
      const list$ = replacingReducerPod([{ id: 'a', label: 'first' }]);
      // (Kept, and not read by position inside the satellite: that would follow the length)
      const firstLabel$ = list$[0].label;
      const firstReader = vi.fn();
      satellite(() => {
        firstReader(firstLabel$.get());
      });

      list$.dispatch(() => [
        { id: 'a', label: 'first' },
        { id: 'b', label: 'second' },
      ]);

      expect(firstReader).toHaveBeenCalledTimes(1);
      expect(list$.length.get()).toBe(2);
    });

    it('finds a new record in a Map and a Set the reducer keyed by it', () => {
      interface Warehouse {
        id: string;
      }
      interface Archive {
        selected: Warehouse | null;
        stock: Map<Warehouse, number>;
        enabled: Set<Warehouse>;
      }
      const archive$ = reducerPod<Archive, { type: 'LOAD'; record: Warehouse }>(
        (_previous, action) => ({
          selected: action.record,
          stock: new Map([[action.record, 12]]),
          enabled: new Set([action.record]),
        }),
        { selected: null, stock: new Map(), enabled: new Set() },
      );

      archive$.dispatch((type) => ({ type: type.LOAD, record: { id: 'north' } }));

      const { selected, stock, enabled } = archive$.get();
      expect(stock.get(selected as Warehouse)).toBe(12);
      expect(enabled.has(selected as Warehouse)).toBe(true);
    });

    it('stores a Map of the state as it is when the reducer returns it again', () => {
      const stock = new Map([[{ id: 'north' }, 12]]);
      const archive$ = replacingReducerPod({ stock, revision: 1 });

      archive$.dispatch(() => ({ stock, revision: 2 }));

      expect(archive$.stock.get()).toBe(stock);
    });

    it('stores a copy of a Map the reducer made, with the objects of the state in it as they are', () => {
      const known = { id: 'north' };
      const archive$ = replacingReducerPod<{
        selected: { id: string };
        stock: Map<unknown, number>;
      }>({ selected: known, stock: new Map() });
      const nextStock = new Map<unknown, number>([
        [known, 12],
        ['south', 3],
      ]);

      archive$.dispatch(() => ({ selected: known, stock: nextStock }));

      expect(archive$.stock.get()).not.toBe(nextStock);
      expect([...archive$.stock.get()]).toEqual([...nextStock]);
      expect(archive$.stock.get().get(known)).toBe(12);
    });

    it('stores a function value instead of calling it as an updater', () => {
      const formatter = (): string => 'formatted';
      const handlers$ = replacingReducerPod({ format: undefined as unknown });

      handlers$.dispatch(() => ({ format: formatter }));

      expect(handlers$.format.get()).toBe(formatter);
    });
  });

  describe('middleware', () => {
    it('calls every middleware in order with the action, previous state, and next state', () => {
      const calls: string[] = [];
      const firstMiddleware = vi.fn(() => calls.push('first'));
      const secondMiddleware = vi.fn(() => calls.push('second'));
      const counter$ = reducerPod(
        counterReducer,
        { count: 0 },
        { middleware: [firstMiddleware, secondMiddleware] },
      );

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(calls).toEqual(['first', 'second']);
      expect(firstMiddleware).toHaveBeenCalledWith(
        { type: 'increment' },
        { count: 0 },
        { count: 1 },
      );
    });

    it('sees the committed state when it runs', () => {
      const observedCounts: number[] = [];
      const counter$ = reducerPod(
        counterReducer,
        { count: 0 },
        { middleware: [() => observedCounts.push(counter$.count.peek())] },
      );

      counter$.dispatch((type) => ({ type: type.set, payload: 3 }));

      expect(observedCounts).toEqual([3]);
    });
  });

  describe('read-only surface', () => {
    it('exposes no mutation methods', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });
      const untypedCounter = counter$ as unknown as Record<string, unknown>;

      expect(untypedCounter.set).toBeUndefined();
      expect(untypedCounter.reset).toBeUndefined();
      expect(untypedCounter.restore).toBeUndefined();
      expect(untypedCounter.hydrate).toBeUndefined();
      expect(untypedCounter.readonly).toBeUndefined();
      expect((counter$.count as unknown as Record<string, unknown>).set).toBeUndefined();
    });

    it('says it is read-only when a property is assigned', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });

      expect(() => {
        (counter$ as unknown as Record<string, unknown>).count = 5;
      }).toThrow('Rocket State: this pod is read-only');
      expect(counter$.count.get()).toBe(0);
    });

    it('resolves to the same pod node as its internal state', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 });

      expect(getPodNode(counter$).peek()).toEqual({ count: 0 });
    });
  });

  describe('DevTools reporting', () => {
    it('emits one reducerPod event per dispatch with the action and next state', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 }, { identify: 'Counter' });
      const events = recordInstrumentationEvents();

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(events).toEqual([
        {
          source: 'reducerPod',
          identify: 'Counter',
          value: { count: 1 },
          action: { type: 'increment' },
        },
      ]);
    });

    it('emits nothing when devtools is false', () => {
      const counter$ = reducerPod(
        counterReducer,
        { count: 0 },
        { identify: 'Counter', devtools: false },
      );
      const events = recordInstrumentationEvents();

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(events).toEqual([]);
    });

    it('emits nothing without identify, even with devtools true', () => {
      const counter$ = reducerPod(counterReducer, { count: 0 }, { devtools: true });
      const events = recordInstrumentationEvents();

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(events).toEqual([]);
    });
  });
});

describe('reuseUnchangedParts()', () => {
  /** What a dispatch stores when the state is `previousValue` and the reducer returns `nextValue`. */
  function storeAfterReducing(previousValue: unknown, nextValue: unknown): unknown {
    const stateObjects = new WeakSet<object>();
    noteStateObjects(previousValue, stateObjects);
    return reuseUnchangedParts(previousValue, nextValue, stateObjects);
  }

  it('returns the previous value itself when nothing changed', () => {
    const previousValue = { count: 1, tags: ['a'] };

    expect(storeAfterReducing(previousValue, { count: 1, tags: ['a'] })).toBe(previousValue);
  });

  it('treats NaN as unchanged', () => {
    const previousValue = { score: Number.NaN };

    expect(storeAfterReducing(previousValue, { score: Number.NaN })).toBe(previousValue);
  });

  it('returns a new primitive as it is', () => {
    expect(storeAfterReducing(1, 2)).toBe(2);
  });

  it("stores a copy of what changed: what is done to the reducer's object later does not reach the state", () => {
    const nextValue = { name: 'Grace', role: { title: 'admiral' } };

    const result = storeAfterReducing({ name: 'Ada', role: { title: 'countess' } }, nextValue);
    nextValue.role.title = 'changed afterwards';

    expect(result).toEqual({ name: 'Grace', role: { title: 'admiral' } });
    expect(result).not.toBe(nextValue);
  });

  it('keeps the previous object for a part that is equal, in a copy of what changed around it', () => {
    const previousValue = { user: { name: 'Ada' }, count: 1 };
    const nextValue = { user: { name: 'Ada' }, count: 2 };

    const result = storeAfterReducing(previousValue, nextValue) as typeof previousValue;

    expect(result).toEqual(nextValue);
    expect(result).not.toBe(nextValue);
    expect(result.user).toBe(previousValue.user);
    // The reducer's object is not changed
    expect(nextValue.user).not.toBe(previousValue.user);
  });

  it('keeps one record the reducer put in two places as one object', () => {
    const initial = { sku: 'boot', stock: 1, details: { category: 'footwear' } };
    // (With a part of its own that is new and equal, which is put back from the state)
    const updated = { sku: 'boot', stock: 2, details: { category: 'footwear' } };

    const result = storeAfterReducing(
      { featured: initial, inventory: [initial] },
      { featured: updated, inventory: [updated] },
    ) as { featured: typeof initial; inventory: Array<typeof initial> };

    expect(result.featured).toEqual(updated);
    expect(result.inventory[0]).toBe(result.featured);
    expect(result.featured.details).toBe(initial.details);
  });

  it('keeps a record that contains itself containing itself', () => {
    interface Product {
      stock: number;
      details: { category: string };
      latest?: Product;
    }
    const original: Product = { stock: 1, details: { category: 'footwear' } };
    original.latest = original;
    const updated: Product = { stock: 2, details: { category: 'footwear' } };
    updated.latest = updated;

    const result = storeAfterReducing(original, updated) as Product;

    expect(result.stock).toBe(2);
    expect(result.latest).toBe(result);
    expect(result.details).toBe(original.details);
  });

  it('keeps one record shared that the reducer put where the state held two', () => {
    const shared = { id: 'shared' };

    const result = storeAfterReducing(
      { first: { id: 'a' }, second: { id: 'b' } },
      { first: shared, second: shared },
    ) as { first: unknown; second: unknown };

    expect(result.first).toEqual(shared);
    expect(result.second).toBe(result.first);
    expect(result.first).not.toBe(shared);
  });

  it('keeps one record shared that the reducer put where the state held two equal ones', () => {
    const previousValue = { first: { id: 'a' }, second: { id: 'a' } };
    const shared = { id: 'a' };

    const result = storeAfterReducing(previousValue, { first: shared, second: shared }) as {
      first: unknown;
      second: unknown;
    };

    // Equal to what the state held first, so it is that object, in both places
    expect(result.first).toBe(previousValue.first);
    expect(result.second).toBe(previousValue.first);
  });

  it('keeps one record shared that the reducer also put where the state held nothing', () => {
    const original = { sku: 'boot', stock: 1 };
    const updated = { sku: 'boot', stock: 2 };

    const result = storeAfterReducing(
      { highlighted: original, rows: [null] },
      { highlighted: updated, rows: [updated] },
    ) as { highlighted: unknown; rows: unknown[] };

    expect(result.rows[0]).toBe(result.highlighted);
    expect(result.highlighted).toEqual(updated);
  });

  it('stores an object of the state as it is in a place where the state held an equal one', () => {
    const original = { sku: 'boot', details: { aisle: 'north' } };
    const previousValue = {
      highlighted: original,
      rows: [{ sku: 'boot', details: { aisle: 'north' } }],
    };

    const result = storeAfterReducing(previousValue, {
      highlighted: original,
      rows: [original],
    }) as typeof previousValue;

    expect(result.highlighted).toBe(original);
    expect(result.rows[0]).toBe(original);
  });

  it('does the same whichever of the two places comes first', () => {
    const original = { sku: 'boot' };
    const previousValue = { rows: [{ sku: 'boot' }], highlighted: original };

    const result = storeAfterReducing(previousValue, {
      rows: [original],
      highlighted: original,
    }) as typeof previousValue;

    expect(result.rows[0]).toBe(original);
    expect(result.highlighted).toBe(original);
  });

  it('keeps two equal copies of an object two places share two objects', () => {
    const original = { sku: 'boot' };
    const previousValue = { highlighted: original, rows: [original] };

    const result = storeAfterReducing(previousValue, {
      highlighted: { ...original },
      rows: [{ ...original }],
    }) as typeof previousValue;

    // The first is the object the state held; the second is another object, as in the result
    expect(result.highlighted).toBe(original);
    expect(result.rows[0]).not.toBe(original);
    expect(result.rows[0]).toEqual(original);
  });

  it('keeps a record that is a value of a Map and a field of the state one object', () => {
    const record = { id: 'north' };

    const result = storeAfterReducing(
      { byId: new Map<string, unknown>(), selected: null },
      { byId: new Map([['north', record]]), selected: record },
    ) as { byId: Map<string, unknown>; selected: unknown };

    expect(result.byId.get('north')).toBe(result.selected);
    expect(result.selected).not.toBe(record);
  });

  it('knows the objects inside a Map and a Set of the state it starts from', () => {
    const key = { id: 'north' };
    const item = { id: 'south' };
    const previousValue = { stock: new Map([[key, { count: 1 }]]), enabled: new Set([item]) };

    const result = storeAfterReducing(previousValue, {
      stock: previousValue.stock,
      enabled: previousValue.enabled,
      first: key,
      second: item,
      third: previousValue.stock.get(key),
    }) as Record<string, unknown>;

    expect(result.first).toBe(key);
    expect(result.second).toBe(item);
    expect(result.third).toBe(previousValue.stock.get(key));
  });

  it('stores a Map that holds itself as a copy that holds itself', () => {
    const loop = new Map<string, unknown>();
    loop.set('self', loop);

    const result = storeAfterReducing({ loop: null }, { loop }) as { loop: Map<string, unknown> };

    expect(result.loop).not.toBe(loop);
    expect(result.loop.get('self')).toBe(result.loop);
  });

  it('keeps the rows a longer list still has, and stores a copy of the row it gained', () => {
    const first = { id: 'a', tags: ['x'] };
    const added = { id: 'b', tags: ['y'] };
    const previousValue = [first];

    const result = storeAfterReducing(previousValue, [{ id: 'a', tags: ['x'] }, added]) as Array<
      typeof first
    >;

    expect(result[0]).toBe(first);
    expect(result[1]).toEqual(added);
    expect(result[1]).not.toBe(added);
    expect(result[1].tags).not.toBe(added.tags);
  });

  it('gives the rows of a reordered list the values they were given', () => {
    const first = { id: 'a' };
    const second = { id: 'b' };

    expect(storeAfterReducing([first, second], [second, first])).toEqual([second, first]);
  });

  it('stores an object where the state held a list with the same keys', () => {
    const result = storeAfterReducing(['a'], { 0: 'a' });

    expect(result).toEqual({ 0: 'a' });
    expect(Array.isArray(result)).toBe(false);
  });

  it('stores an object of another prototype as one of that prototype, although its fields are equal', () => {
    const previousValue = { a: 1 };
    const nextValue = Object.assign(Object.create(null) as Record<string, number>, { a: 1 });

    const result = storeAfterReducing(previousValue, nextValue);

    expect(result).not.toBe(previousValue);
    expect(Object.getPrototypeOf(result)).toBeNull();
    expect(result).toEqual(nextValue);
  });

  it('compares objects without a prototype field by field, and keeps them without one', () => {
    const createWords = (b: number): Record<string, unknown> =>
      Object.assign(Object.create(null) as Record<string, unknown>, { a: { n: 1 }, b });
    const previousValue = createWords(2);

    const result = storeAfterReducing(previousValue, createWords(3)) as Record<string, unknown>;

    expect(result.a).toBe(previousValue.a);
    expect(result.b).toBe(3);
    expect(Object.getPrototypeOf(result)).toBeNull();
  });

  it('sees a field named by a symbol', () => {
    const metadata = Symbol('metadata');

    const result = storeAfterReducing({ [metadata]: 1 }, { [metadata]: 2 }) as Record<
      symbol,
      unknown
    >;

    expect(result[metadata]).toBe(2);
  });

  it('tells an empty slot of a list from one that holds undefined', () => {
    const previousValue = new Array<undefined>(1);

    const result = storeAfterReducing(previousValue, [undefined]) as undefined[];

    expect(result).not.toBe(previousValue);
    expect(0 in result).toBe(true);
  });

  it('replaces a Date instead of comparing inside it', () => {
    const nextDate = new Date(1);

    const result = storeAfterReducing({ when: new Date(0) }, { when: nextDate }) as {
      when: Date;
    };

    expect(result.when).toBe(nextDate);
  });
});
