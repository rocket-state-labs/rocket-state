import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  launchPods,
  liftoff,
  origin,
  persist,
  pod,
  refPod,
  restorePods,
  satellite,
  type InstrumentationEvent,
  type Pod,
  type PodSource,
  type ReadonlyPod,
  type ReadonlyRefPod,
  type RefPod,
  type RestorablePod,
  type RestorableRefPod,
  type StorageAdapter,
} from '../src';
import { getPodNode } from '../src/handle';
import { setInstrumentationListener } from '../src/instrumentation';
import { startStateRecord } from '../src/stateRecord';
import { readAsOf, releaseStateRecord } from '../src/tracking';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** How many satellites, computed pods and listeners are subscribed to a pod right now. */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

function readGet(pod$: object): unknown {
  return (pod$ as { get?: unknown }).get;
}

function createStorage(entries: Record<string, string> = {}): StorageAdapter {
  return {
    getItem: (key) => entries[key] ?? null,
    setItem: (key, value) => {
      entries[key] = value;
    },
  };
}

describe('refPod()', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('has no .get(), at any depth and for any value', () => {
    it('has none on a pod of an object, nor on its child pods', () => {
      const pointer$ = refPod({ position: { x: 1, y: 2 }, label: 'start' });

      expect(readGet(pointer$)).toBeUndefined();
      expect(readGet(pointer$.position)).toBeUndefined();
      expect(readGet(pointer$.position.x)).toBeUndefined();
      expect(pointer$.position.x.peek()).toBe(1);
      expect(pointer$.label.peek()).toBe('start');
    });

    it('has none on a pod of a list, its items, the fields of its items and its length', () => {
      const timers$ = refPod([{ id: 1, handle: 10 }]);

      expect(readGet(timers$)).toBeUndefined();
      expect(readGet(timers$[0])).toBeUndefined();
      expect(readGet(timers$[0].handle)).toBeUndefined();
      expect(readGet(timers$.length)).toBeUndefined();
      expect(timers$.length.peek()).toBe(1);
      expect(timers$[0].handle.peek()).toBe(10);
    });

    it('has none on a pod of a string, a number, a boolean or null', () => {
      const values$ = [refPod('draft'), refPod(42), refPod(true), refPod(null)];

      for (const value$ of values$) {
        expect(readGet(value$)).toBeUndefined();
        // (A plain pod of a string is its node, whose class has `get`: a ref pod never is)
        expect(value$).not.toBe(getPodNode(value$));
      }
      expect(values$.map((value$) => value$.peek())).toEqual(['draft', 42, true, null]);
    });

    it('has none on a pod of a Date or a Map, whose fields are no pods', () => {
      const launchedAt$ = refPod(new Date(0));
      const handles$ = refPod(new Map([['tick', 1]]));

      expect(readGet(launchedAt$)).toBeUndefined();
      expect(readGet(handles$)).toBeUndefined();
      expect(launchedAt$.peek().getTime()).toBe(0);
      expect(handles$.peek().get('tick')).toBe(1);
    });

    it('has none on a leaf that holds an object later', () => {
      const measurement$ = refPod<number | { width: number }>(0);

      measurement$.set({ width: 320 });

      const width$ = (measurement$ as unknown as RefPod<{ width: number }>).width;
      expect(readGet(measurement$)).toBeUndefined();
      expect(readGet(width$)).toBeUndefined();
      expect(width$.peek()).toBe(320);
    });

    it('has none on a child asked for before its parent holds an object', () => {
      const session$ = refPod<{ token: string } | null>(null);
      const token$ = session$.token;

      session$.set({ token: 'abc' });

      expect(readGet(token$)).toBeUndefined();
      expect(token$.peek()).toBe('abc');
      expect(session$.token).toBe(token$);
    });

    it('keeps `get` a reserved name: a field called get has no child pod', () => {
      const request$ = refPod({ get: '/missions', post: '/launch' });

      expect(readGet(request$)).toBeUndefined();
      expect(request$.peek().get).toBe('/missions');
      expect(request$.post.peek()).toBe('/launch');
    });

    it('hands out the same child pod every time', () => {
      const pointer$ = refPod({ position: { x: 1 } });

      expect(pointer$.position).toBe(pointer$.position);
      expect(pointer$.position.x).toBe(pointer$.position.x);
    });
  });

  describe('is never a dependency', () => {
    it('subscribes no satellite that reads it', () => {
      const latest$ = refPod({ query: 'mars' });
      let runs = 0;
      satellite(() => {
        runs += 1;
        latest$.peek();
        latest$.query.peek();
      });

      latest$.query.set('venus');
      latest$.set({ query: 'jupiter' });

      expect(runs).toBe(1);
      expect(countSubscribers(latest$)).toBe(0);
      expect(countSubscribers(latest$.query)).toBe(0);
    });

    it('subscribes nobody to the length of a list read by position', () => {
      const timers$ = refPod([{ handle: 1 }, { handle: 2 }]);
      let runs = 0;
      satellite(() => {
        runs += 1;
        timers$[1].handle.peek();
      });

      timers$.push({ handle: 3 });
      timers$.remove((timer) => timer.handle === 1);

      expect(runs).toBe(1);
      expect(countSubscribers(timers$.length)).toBe(0);
    });

    it('is not tracked by a computed pod that reads it', () => {
      const rate$ = refPod(2);
      const amount$ = pod(10);
      const total$ = pod(() => amount$.get() * rate$.peek());
      const totals: number[] = [];
      satellite(() => {
        totals.push(total$.get());
      });

      rate$.set(3);
      expect(totals).toEqual([20]);

      amount$.set(11);
      expect(totals).toEqual([20, 33]);
    });

    it('is not tracked inside launchPods(), which tracks nothing anyway', () => {
      const latest$ = refPod(0);
      let runs = 0;
      satellite(() => {
        runs += 1;
        launchPods(() => latest$.peek());
      });

      latest$.set(1);

      expect(runs).toBe(1);
    });
  });

  describe('.onChange()', () => {
    it('tells a listener of every change, with the value before', () => {
      const latest$ = refPod({ query: 'mars' });
      const changes: Array<[string, string]> = [];
      latest$.query.onChange((query, queryBefore) => changes.push([query, queryBefore]));

      latest$.query.set('venus');
      latest$.set({ query: 'jupiter' });

      expect(changes).toEqual([
        ['venus', 'mars'],
        ['jupiter', 'venus'],
      ]);
    });

    it('stops and listens again', () => {
      const latest$ = refPod(0);
      const values: number[] = [];
      const [unsubscribe, subscribe] = latest$.onChange((value) => values.push(value));

      unsubscribe();
      latest$.set(1);
      subscribe();
      latest$.set(2);

      expect(values).toEqual([2]);
    });
  });

  describe('every write method', () => {
    it('sets a value, or one worked out from the value before', () => {
      const count$ = refPod(1);

      count$.set(2);
      count$.set((count) => count * 10);

      expect(count$.peek()).toBe(20);
    });

    it('asks the comparator it was given, alone or as an option', () => {
      const highest$ = refPod(5, (nextValue, previousValue) => nextValue > previousValue);
      const lowest$ = refPod(5, {
        shouldUpdate: (nextValue, previousValue) => nextValue < previousValue,
      });

      highest$.set(3);
      lowest$.set(3);
      highest$.set(9);
      lowest$.set(9);

      expect(highest$.peek()).toBe(9);
      expect(lowest$.peek()).toBe(3);
    });

    it('restores a snapshot, resets and hydrates', () => {
      const draft$ = refPod({ title: 'Apollo', tags: ['moon'] });
      const snapshot = draft$.snapshot();
      draft$.title.set('Gemini');

      expect(snapshot).toEqual({ title: 'Apollo', tags: ['moon'] });
      expect(snapshot.tags).not.toBe(draft$.peek().tags);

      draft$.restore(snapshot);
      expect(draft$.title.peek()).toBe('Apollo');

      draft$.hydrate({ title: 'Skylab', tags: [] });
      expect(draft$.peek()).toEqual({ title: 'Skylab', tags: [] });

      draft$.reset();
      expect(draft$.peek()).toEqual({ title: 'Apollo', tags: ['moon'] });
    });

    it('pushes and removes, with the pods of the items following them', () => {
      const timers$ = refPod([{ handle: 1 }, { handle: 2 }]);
      const second$ = timers$[1];

      expect(timers$.push({ handle: 3 }, origin('Scheduler'))).toBe(3);
      expect(timers$.remove((timer) => timer.handle === 1)).toEqual([{ handle: 1 }]);

      expect(timers$.peek()).toEqual([{ handle: 2 }, { handle: 3 }]);
      expect(timers$[0]).toBe(second$);
      expect(second$.handle.peek()).toBe(2);
    });

    it('treats push and remove as fields of an object', () => {
      const actions$ = refPod({ push: 'notify', remove: 'discard' });

      expect(actions$.push.peek()).toBe('notify');
      expect(actions$.remove.peek()).toBe('discard');
    });

    it('writes a child pod into its parent', () => {
      const pointer$ = refPod({ position: { x: 1, y: 2 } });
      const before = pointer$.peek();

      pointer$.position.x.set(5);

      expect(pointer$.peek()).toEqual({ position: { x: 5, y: 2 } });
      expect(before).toEqual({ position: { x: 1, y: 2 } });
    });

    it('refuses an assignment, as every pod does', () => {
      const pointer$ = refPod({ x: 1 });

      expect(() => {
        (pointer$ as unknown as { x: number }).x = 2;
      }).toThrow('Rocket State: use .set() to change a pod');
    });

    it('has a length that is read-only', () => {
      const timers$ = refPod([1, 2]);

      expect((timers$.length as unknown as { set?: unknown }).set).toBeUndefined();
      expect(readGet(timers$.length)).toBeUndefined();
    });
  });

  describe('a function', () => {
    it('is the value it holds, never a compute function', () => {
      const onSave = vi.fn();
      const onSave$ = refPod(onSave);

      expect(onSave$.peek()).toBe(onSave);
      expect(onSave).not.toHaveBeenCalled();
      expect(readGet(onSave$)).toBeUndefined();
    });

    it('is replaced through an updater, as a function given to .set() is one', () => {
      const first = vi.fn();
      const second = vi.fn();
      const onSave$ = refPod<() => void>(first);

      onSave$.set(() => second);

      expect(onSave$.peek()).toBe(second);
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();
    });
  });

  describe('.readonly()', () => {
    it('gives a view with neither .get() nor a write method', () => {
      const pointer$ = refPod({ position: { x: 1 }, trail: [1] });
      const view$ = pointer$.readonly();

      expect(readGet(view$)).toBeUndefined();
      expect((view$ as unknown as { set?: unknown }).set).toBeUndefined();
      expect((view$ as unknown as { readonly?: unknown }).readonly).toBeUndefined();
      expect((view$.trail as unknown as { push?: unknown }).push).toBeUndefined();
      expect(readGet(view$.position.x)).toBeUndefined();
      expect((view$.position.x as unknown as { set?: unknown }).set).toBeUndefined();
      expect(view$.position.x.peek()).toBe(1);
      expect(pointer$.readonly()).toBe(view$);
    });

    it('follows the pod and refuses an assignment', () => {
      const pointer$ = refPod({ x: 1 });
      const view$ = pointer$.readonly();
      const values: number[] = [];
      view$.x.onChange((x) => values.push(x));

      pointer$.x.set(2);

      expect(view$.x.peek()).toBe(2);
      expect(values).toEqual([2]);
      expect(() => {
        (view$ as unknown as { x: number }).x = 3;
      }).toThrow('Rocket State: this pod is read-only');
    });
  });

  describe('restorePods()', () => {
    it('resets a ref pod with every other pod', () => {
      const latest$ = refPod({ query: 'mars' });
      const count$ = pod(0);
      latest$.query.set('venus');
      count$.set(1);

      restorePods();

      expect(latest$.peek()).toEqual({ query: 'mars' });
      expect(count$.get()).toBe(0);
    });

    it('takes a ref pod in { only } and { except }', () => {
      const latest$ = refPod({ query: 'mars' });
      const count$ = pod(0);
      latest$.query.set('venus');
      count$.set(1);

      restorePods({ except: [latest$.query] });
      expect(latest$.query.peek()).toBe('venus');
      expect(count$.get()).toBe(0);

      restorePods({ only: [latest$.readonly()] });
      expect(latest$.query.peek()).toBe('mars');
    });

    it('leaves out one created with restorable: false', () => {
      const latest$ = refPod(0, { restorable: false });
      latest$.set(1);

      restorePods();

      expect(latest$.peek()).toBe(1);
    });
  });

  describe('persist', () => {
    it('loads the stored value, says so, and stores every change', () => {
      const entries = { draft: '{"title":"Stored"}' };
      const draft$ = refPod(
        { title: 'Blank', words: 0 },
        { persist: persist({ key: 'draft', storage: createStorage(entries) }) },
      );

      expect(draft$.peek()).toEqual({ title: 'Stored', words: 0 });
      expect(draft$.isHydrated.get()).toBe(true);

      draft$.words.set(3);

      expect(JSON.parse(entries.draft)).toEqual({ title: 'Stored', words: 3 });
    });

    it('refuses what persist() did not make, before storage is touched', () => {
      const storage = createStorage();
      const getItem = vi.spyOn(storage, 'getItem');

      expect(() => refPod(0, { persist: { key: 'count' } as never })).toThrow(
        "Rocket State: persist takes persist('key')",
      );
      expect(getItem).not.toHaveBeenCalled();
    });
  });

  describe('DevTools', () => {
    it('reports a labelled ref pod as refPod/<identify>, with the origin of the write', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const latest$ = refPod({ query: 'mars' }, { identify: 'Latest query' });

      latest$.query.set('venus', origin('SearchBox'));

      expect(events).toEqual([
        {
          source: 'refPod',
          identify: 'Latest query',
          value: { query: 'venus' },
          origin: 'SearchBox',
        },
      ]);
    });

    it('names it as what triggered a listener', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const latest$ = refPod({ query: 'mars' }, { identify: 'Latest query' });
      latest$.query.onChange(() => {}, { identify: 'Query logger' });

      latest$.query.set('venus');

      expect(events.find((event) => event.identify === 'Query logger')?.triggeredBy).toEqual([
        'Latest query.query',
      ]);
    });

    it('reports nothing for an unlabelled ref pod', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const latest$ = refPod(0);

      latest$.set(1);

      expect(events).toEqual([]);
    });
  });

  describe('read as of an earlier moment (what a hydrating page does)', () => {
    afterEach(() => {
      // No record is left for the next test: without `WeakRef`, a release ends it
      vi.stubGlobal('WeakRef', undefined);
      releaseStateRecord();
      vi.unstubAllGlobals();
    });

    it('answers .peek() with the value of then, at any depth', () => {
      const latest$ = refPod({ query: 'mars', tags: ['red'] });
      const record = startStateRecord();

      latest$.query.set('venus');
      latest$.tags.push('dusty');

      expect(readAsOf(record, () => latest$.peek())).toEqual({ query: 'mars', tags: ['red'] });
      expect(readAsOf(record, () => latest$.tags.length.peek())).toBe(1);
      expect(latest$.tags.length.peek()).toBe(2);
    });

    it('takes remove for the field of the object it held then, when it holds a list now', () => {
      type Entry = { remove: string } | string[];
      const entry$ = refPod<Entry>({ remove: 'Triage' });
      const record = startStateRecord();

      entry$.set(['Archived ticket']);

      const removeThen = readAsOf(record, () =>
        (entry$ as unknown as { remove: RefPod<string> }).remove.peek(),
      );
      expect(removeThen).toBe('Triage');
      expect(typeof (entry$ as unknown as { remove: unknown }).remove).toBe('function');
    });
  });

  describe('the types', () => {
    it('have no get at any depth, and every other method', () => {
      const pointer$ = refPod({ position: { x: 1 }, trail: [1], label: 'start' as string | null });

      expectTypeOf(pointer$).toEqualTypeOf<
        RefPod<{ position: { x: number }; trail: number[]; label: string | null }>
      >();
      expectTypeOf(pointer$).not.toHaveProperty('get');
      expectTypeOf(pointer$.position.x).toEqualTypeOf<RefPod<number>>();
      expectTypeOf(pointer$.position.x).not.toHaveProperty('get');
      expectTypeOf(pointer$.trail[0]).toEqualTypeOf<RefPod<number>>();
      expectTypeOf(pointer$.trail.length).toEqualTypeOf<ReadonlyRefPod<number>>();
      expectTypeOf(pointer$.readonly()).toEqualTypeOf<
        ReadonlyRefPod<{ position: { x: number }; trail: number[]; label: string | null }>
      >();
      expectTypeOf(pointer$.readonly()).not.toHaveProperty('get');
      expectTypeOf(pointer$.readonly()).not.toHaveProperty('set');
      expectTypeOf(pointer$.peek()).toEqualTypeOf<{
        position: { x: number };
        trail: number[];
        label: string | null;
      }>();
      expectTypeOf(pointer$.trail.push).toBeCallableWith(2);
      expectTypeOf(pointer$.label.set).toBeCallableWith(null);
    });

    it('type a function as the value it is', () => {
      const onSave$ = refPod((title: string) => title.length);

      expectTypeOf(onSave$).toEqualTypeOf<RefPod<(title: string) => number>>();
      expectTypeOf(onSave$.peek()).toEqualTypeOf<(title: string) => number>();
    });

    it('do not let a ref pod pass for a pod that is read with get()', () => {
      expectTypeOf<RefPod<number>>().not.toMatchTypeOf<Pod<number>>();
      expectTypeOf<RefPod<number>>().not.toMatchTypeOf<ReadonlyPod<number>>();
      expectTypeOf<RefPod<number>>().not.toMatchTypeOf<PodSource<number>>();
      expectTypeOf<ReadonlyRefPod<number>>().not.toMatchTypeOf<PodSource<number>>();
      expectTypeOf(liftoff).parameter(0).not.toMatchTypeOf<RefPod<boolean>>();
    });

    it('let restorePods() take a ref pod and its view', () => {
      const latest$ = refPod({ query: 'mars' });

      expectTypeOf(latest$).toMatchTypeOf<RestorableRefPod>();
      expectTypeOf(latest$.query.readonly()).toMatchTypeOf<RestorableRefPod>();
      expectTypeOf(latest$).not.toMatchTypeOf<RestorablePod>();
      expectTypeOf(restorePods).toBeCallableWith({ only: [latest$, latest$.query.readonly()] });
    });

    it('type a persisted ref pod with its isHydrated flag', () => {
      const draft$ = refPod(
        { title: '' },
        { persist: persist({ key: 'draft', storage: createStorage() }) },
      );
      const imported$ = refPod(
        { isHydrated: false },
        { persist: persist({ key: 'imported', storage: createStorage() }) },
      );

      expectTypeOf(draft$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(draft$.title).toEqualTypeOf<RefPod<string>>();
      expectTypeOf(imported$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(imported$.readonly().isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(imported$).not.toHaveProperty('get');
    });
  });
});
