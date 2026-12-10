import { describe, it, expect, expectTypeOf, afterEach } from 'vitest';
import {
  pod,
  persist,
  restorePods,
  type ComputedPod,
  type ObjectPodChildren,
  type Pod,
  type ReadonlyObjectPodChildren,
  type PersistedPod,
  type PodSource,
  type ReadonlyPod,
  type ReducerPod,
  type StrictPersistedPod,
  type StrictReducerPod,
} from '../src';
import { usePod, usePodValue, useReducerPod } from '../src/react';
import { reducerPod } from '../src/reducer';

/** A storage that holds nothing and counts how often it was read. */
function emptyStorage() {
  const storage = {
    reads: 0,
    getItem() {
      storage.reads++;
      return null;
    },
    setItem() {},
  };
  return storage;
}

/** What `.set()` of a pod accepts. */
type SetArgument<Handle extends { set(value: never): void }> = Parameters<Handle['set']>[0];

describe('the types of pods, as the code runs them', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a pod of a tuple that may be null', () => {
    type InventoryRow = [sku: string, quantity: number];

    it('gives each position the type it has there, or undefined', () => {
      const inventory$ = pod<InventoryRow | null>(null);

      expectTypeOf(inventory$[0]).toEqualTypeOf<Pod<string | undefined>>();
      expectTypeOf(inventory$[1]).toEqualTypeOf<Pod<number | undefined>>();
      expectTypeOf<number>().not.toMatchTypeOf<SetArgument<(typeof inventory$)[0]>>();

      inventory$.hydrate(['clamp', 4]);
      inventory$[0].set('bolt');
      expect(inventory$.get()).toEqual(['bolt', 4]);
    });

    it('does the same on its read-only view', () => {
      const inventory$ = pod<InventoryRow | null>(['clamp', 4]);

      expectTypeOf(inventory$.readonly()[0]).toEqualTypeOf<ReadonlyPod<string | undefined>>();
      expectTypeOf(inventory$.readonly()[1].get()).toEqualTypeOf<number | undefined>();

      expect(inventory$.readonly()[0].get()).toBe('clamp');
    });

    it('does the same for a tuple that may be undefined', () => {
      const pair$ = pod<[label: string, count: number] | undefined>(undefined);

      expectTypeOf(pair$[1]).toEqualTypeOf<Pod<number | undefined>>();

      expect(pair$[1].get()).toBeUndefined();
    });

    it('keeps the list methods and the length of a list that may be null', () => {
      const inventory$ = pod<InventoryRow | null>(null);

      expectTypeOf(inventory$.length.get()).toEqualTypeOf<number | undefined>();
      expectTypeOf(inventory$.push).toBeFunction();

      expect(inventory$.length.get()).toBeUndefined();
    });
  });

  describe('a name a pod answers itself, where the value has a field of that name', () => {
    it('is the method on every kind of pod, and never a child pod', () => {
      const record = {
        get: 1,
        peek: 1,
        onChange: 1,
        snapshot: 1,
        set: 1,
        restore: 1,
        reset: 1,
        hydrate: 1,
        readonly: 1,
        label: 'a',
      };
      const record$ = pod(record);
      const view$ = record$.readonly();
      const computed$ = pod(() => record$.get());
      const reducer$ = reducerPod((state: typeof record) => state, record);

      expectTypeOf<keyof ObjectPodChildren<typeof record>>().toEqualTypeOf<'label'>();
      expectTypeOf<keyof ReadonlyObjectPodChildren<typeof record>>().toEqualTypeOf<'label'>();
      expectTypeOf(view$).not.toHaveProperty('set');
      expectTypeOf(computed$).not.toHaveProperty('reset');
      expectTypeOf(reducer$).not.toHaveProperty('hydrate');

      for (const name of ['get', 'peek', 'onChange', 'snapshot'] as const) {
        expect([record$, view$, computed$, reducer$].map((handle) => typeof handle[name])).toEqual([
          'function',
          'function',
          'function',
          'function',
        ]);
      }
      for (const name of ['set', 'restore', 'reset', 'hydrate', 'readonly']) {
        const handles: object[] = [view$, computed$, reducer$];
        expect(typeof (record$ as unknown as Record<string, unknown>)[name]).toBe('function');
        expect(handles.map((handle) => (handle as Record<string, unknown>)[name])).toEqual([
          undefined,
          undefined,
          undefined,
        ]);
      }
    });

    it('is a field like any other on a pod that is not persisted, and below a persisted root', () => {
      const status$ = pod({ isHydrated: 'server status' });
      const imported$ = pod(
        { meta: { isHydrated: 'upstream' } },
        { persist: persist({ key: 'import-meta', storage: emptyStorage() }) },
      );

      expectTypeOf(status$.isHydrated).toEqualTypeOf<Pod<string>>();
      expectTypeOf(imported$.meta.isHydrated).toEqualTypeOf<Pod<string>>();

      expect(status$.isHydrated.get()).toBe('server status');
      expect(imported$.meta.isHydrated.get()).toBe('upstream');
    });

    it('leaves push, remove and length fields of an object, which no object pod answers itself', () => {
      const queue = { push: 1, remove: 2, length: 3 };
      const queue$ = pod(queue);
      const computed$ = pod(() => queue$.get());

      expectTypeOf(queue$.push).toEqualTypeOf<Pod<number>>();
      expectTypeOf(queue$.readonly().remove).toEqualTypeOf<ReadonlyPod<number>>();
      expectTypeOf(computed$.length).toEqualTypeOf<ReadonlyPod<number>>();

      expect(queue$.push.get()).toBe(1);
      expect(queue$.readonly().remove.get()).toBe(2);
      expect(computed$.length.get()).toBe(3);
    });
  });

  describe('a value with a field named like a member of its persisted or reducer pod', () => {
    it('gives a persisted pod whose value has a field isHydrated the read-only flag', () => {
      const imported$ = pod(
        { isHydrated: 'upstream payload text' },
        { persist: persist({ key: 'import-status', storage: emptyStorage() }) },
      );

      expectTypeOf(imported$).toEqualTypeOf<StrictPersistedPod<{ isHydrated: string }>>();
      expectTypeOf(imported$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(imported$.isHydrated).not.toHaveProperty('set');
      expectTypeOf(imported$.isHydrated.onChange)
        .parameter(0)
        .toEqualTypeOf<(value: boolean, previousValue: boolean) => void>();

      expect(imported$.isHydrated.get()).toBe(true);
      expect((imported$.isHydrated as unknown as { set?: unknown }).set).toBeUndefined();
      expect(imported$.get().isHydrated).toBe('upstream payload text');
    });

    it('gives its read-only view the flag too', () => {
      const imported$ = pod(
        { isHydrated: 'upstream payload text', label: 'a' },
        { persist: persist({ key: 'import-status', storage: emptyStorage() }) },
      );

      expectTypeOf(imported$.readonly().isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(imported$.readonly().label).toEqualTypeOf<ReadonlyPod<string>>();

      expect(imported$.readonly().isHydrated.get()).toBe(true);
    });

    it('does the same for a field that may be missing, a value that may be null and a dictionary', () => {
      const storage = emptyStorage();
      const optional$ = pod<{ isHydrated?: string; label: string }>(
        { label: 'a' },
        { persist: persist({ key: 'optional', storage }) },
      );
      const nullable$ = pod<{ isHydrated: string } | null>(null, {
        persist: persist({ key: 'nullable', storage }),
      });
      const dictionary$ = pod<Record<string, number>>(
        {},
        { persist: persist({ key: 'dict', storage }) },
      );

      expectTypeOf(optional$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(nullable$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(dictionary$.isHydrated).toEqualTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(dictionary$.other).toEqualTypeOf<Pod<number>>();

      expect([optional$, nullable$, dictionary$].map((pod$) => pod$.isHydrated.get())).toEqual([
        true,
        true,
        true,
      ]);
    });

    it('leaves every other value the ordinary persisted pod', () => {
      class Inventory {
        count = 1;
      }
      const inStorage = persist({ key: 'k', storage: emptyStorage() });
      const parse = (text: string): unknown => JSON.parse(text);

      expectTypeOf(pod({ theme: 'light' }, { persist: inStorage })).toEqualTypeOf<
        PersistedPod<{ theme: string }>
      >();
      expectTypeOf(pod(0, { persist: inStorage })).toEqualTypeOf<PersistedPod<number>>();
      expectTypeOf(pod(['a'], { persist: inStorage })).toEqualTypeOf<PersistedPod<string[]>>();
      expectTypeOf(pod(null, { persist: inStorage })).toEqualTypeOf<PersistedPod<null>>();
      expectTypeOf(pod<{ a: number } | null>(null, { persist: inStorage })).toEqualTypeOf<
        PersistedPod<{ a: number } | null>
      >();
      expectTypeOf(pod(new Inventory(), { persist: inStorage })).toEqualTypeOf<
        PersistedPod<Inventory>
      >();
      expectTypeOf(pod(new Date(0), { persist: inStorage })).toEqualTypeOf<PersistedPod<Date>>();
      expectTypeOf(pod({}, { persist: inStorage })).toEqualTypeOf<PersistedPod<{}>>();
      expectTypeOf(pod(parse('1'), { persist: inStorage })).toEqualTypeOf<PersistedPod<unknown>>();
      expectTypeOf(pod(JSON.parse('1'), { persist: inStorage })).toEqualTypeOf<PersistedPod<any>>();
    });

    it('leaves a field isHydrated below the root, or on a pod that is not persisted, a child pod', () => {
      const status$ = pod({ isHydrated: 'server status' });
      const imported$ = pod(
        { meta: { isHydrated: 'upstream' } },
        { persist: persist({ key: 'import-meta', storage: emptyStorage() }) },
      );

      expectTypeOf(status$.isHydrated).toEqualTypeOf<Pod<string>>();
      expectTypeOf(imported$.meta.isHydrated).toEqualTypeOf<Pod<string>>();

      expect(status$.isHydrated.get()).toBe('server status');
      expect(imported$.meta.isHydrated.get()).toBe('upstream');
    });

    it('gives a reducer pod whose state has a field dispatch the dispatch method only', () => {
      interface Shipment {
        dispatch: { carrier: string };
        tracking: { code: string };
      }
      type Action = { type: 'SET_CARRIER'; carrier: string };
      const shipment$ = reducerPod<Shipment, Action>(
        (state, action) => ({ ...state, dispatch: { carrier: action.carrier } }),
        { dispatch: { carrier: 'ground' }, tracking: { code: 'local-17' } },
      );
      const inferred$ = reducerPod((state: Shipment, _action: Action) => state, {
        dispatch: { carrier: 'ground' },
        tracking: { code: 'local-17' },
      });

      expectTypeOf(shipment$).toEqualTypeOf<StrictReducerPod<Shipment, Action>>();
      expectTypeOf(inferred$).toEqualTypeOf<StrictReducerPod<Shipment, Action>>();
      expectTypeOf(shipment$.dispatch).not.toHaveProperty('carrier');
      expectTypeOf(shipment$.tracking.code).toEqualTypeOf<ReadonlyPod<string>>();

      shipment$.dispatch((type) => ({ type: type.SET_CARRIER, carrier: 'express' }));
      expect(shipment$.get().dispatch.carrier).toBe('express');
      expect((shipment$.dispatch as unknown as { carrier?: unknown }).carrier).toBeUndefined();
    });

    it('leaves a reducer pod of any other state the ordinary one', () => {
      const counter$ = reducerPod((count: number, _action: { type: 'add' }) => count + 1, 0);
      const settings$ = reducerPod(
        (
          _state: { theme: 'light' | 'dark' },
          action: { type: 'set'; theme: 'light' | 'dark' },
        ) => ({
          theme: action.theme,
        }),
        { theme: 'light' },
      );

      expectTypeOf(counter$).toEqualTypeOf<ReducerPod<number, { type: 'add' }>>();
      expectTypeOf(settings$.theme).toEqualTypeOf<ReadonlyPod<'light' | 'dark'>>();
    });

    it('does the same through usePod() and useReducerPod()', () => {
      const createImported = () => usePod({ isHydrated: 'text' }, { persist: persist('k') });
      const createSettings = () => usePod({ theme: 'light' }, { persist: persist('k') });
      const createShipment = () =>
        useReducerPod((state: { dispatch: number }, _action: { type: 'add' }) => state, {
          dispatch: 1,
        });

      expectTypeOf(createImported).returns.toEqualTypeOf<
        StrictPersistedPod<{ isHydrated: string }>
      >();
      expectTypeOf(createSettings).returns.toEqualTypeOf<PersistedPod<{ theme: string }>>();
      expectTypeOf(createShipment).returns.toEqualTypeOf<
        StrictReducerPod<{ dispatch: number }, { type: 'add' }>
      >();
    });
  });

  describe('generic code given a persisted pod or a reducer pod', () => {
    it('can hand a persisted pod on as a Pod and as a ReadonlyPod', () => {
      function createStored<T>(key: string, initialValue: T): Pod<T> {
        return pod(initialValue, { persist: persist({ key, storage: emptyStorage() }) });
      }
      function asReadonly<T>(stored$: PersistedPod<T>): ReadonlyPod<T> {
        return stored$;
      }
      function viewOf<T>(stored$: PersistedPod<T>): ReadonlyPod<T> {
        return stored$.readonly();
      }
      function asSource<T>(stored$: PersistedPod<T>): PodSource<T> {
        return stored$;
      }
      const stored$ = pod(
        { theme: 'light' },
        { persist: persist({ key: 'k', storage: emptyStorage() }) },
      );

      expect(createStored('count', 1).get()).toBe(1);
      expect(asReadonly(stored$).get()).toEqual({ theme: 'light' });
      expect(viewOf(stored$).theme.get()).toBe('light');
      expect(typeof asSource(stored$)).toBe('object');
    });

    it('can hand a reducer pod on as a ReadonlyPod and as a PodSource', () => {
      function watch<State, Action extends { type: string }>(
        store$: ReducerPod<State, Action>,
      ): ReadonlyPod<State> {
        return store$;
      }
      function asSource<State, Action>(store$: ReducerPod<State, Action>): PodSource<State> {
        return store$;
      }
      function readInComponent<State, Action>(store$: ReducerPod<State, Action>) {
        return () => usePodValue(store$);
      }
      const counter$ = reducerPod((count: number, _action: { type: 'add' }) => count + 1, 0);

      expect(watch(counter$).get()).toBe(0);
      expect(typeof asSource(counter$)).toBe('object');
      expectTypeOf(readInComponent(counter$)).returns.toEqualTypeOf<number>();
    });
  });

  describe('a function given to pod() with the options of a stored value', () => {
    it('is typed as the computed pod it is, which is never stored', () => {
      const discount$ = pod(5);
      const storage = emptyStorage();
      const quote$ = pod(() => discount$.get() * 2, {
        persist: persist({ key: 'saved quote', storage }),
      });

      expectTypeOf(quote$).toEqualTypeOf<ComputedPod<number>>();
      expectTypeOf(quote$).not.toHaveProperty('set');
      expectTypeOf(quote$).not.toHaveProperty('isHydrated');

      expect(quote$.get()).toBe(10);
      expect((quote$ as unknown as { set?: unknown }).set).toBeUndefined();
      expect(storage.reads).toBe(0);
    });

    it('is typed so with restorable too', () => {
      const discount$ = pod(5);
      const quote$ = pod(() => discount$.get() * 2, { restorable: false });

      expectTypeOf(quote$).toEqualTypeOf<ComputedPod<number>>();

      expect(quote$.get()).toBe(10);
    });

    it('is typed so by usePod() too', () => {
      const createQuote = () => usePod(() => 2, { persist: persist('saved quote') });

      expectTypeOf(createQuote).returns.toEqualTypeOf<ComputedPod<number>>();
    });
  });
});
