import { describe, it, expect, afterEach, vi } from 'vitest';
import { origin, persist, pod, refPod, restorePods, satellite, type StorageAdapter } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

/** `get` read off a pod forced past its types: a ref pod has none. */
function readGet(pod$: unknown): unknown {
  return (pod$ as { get?: unknown }).get;
}

function handlers(): Map<string, () => string> {
  return new Map([['save', () => 'saved']]);
}

describe('a ref pod that holds a Map or a Set (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('reads', () => {
    it('has no get of either form, and so no pod per entry', () => {
      const handlers$ = refPod(handlers());

      expect(readGet(handlers$)).toBeUndefined();
      expect(readGet(handlers$.readonly())).toBeUndefined();
      expect((handlers$ as unknown as Record<string, unknown>).save).toBeUndefined();
    });

    it('reads the Map with peek(), and size, has and the iterators as a Map does', () => {
      const ticks$ = refPod(
        new Map([
          ['a', 1],
          ['b', 2],
        ]),
      );
      const visited: string[] = [];

      ticks$.forEach((tick, key) => {
        visited.push(`${key}=${tick}`);
      });

      expect(ticks$.peek().get('a')).toBe(1);
      expect(ticks$.size).toBe(2);
      expect(ticks$.has('b')).toBe(true);
      expect(ticks$.has('z')).toBe(false);
      expect([...ticks$.keys()]).toEqual(['a', 'b']);
      expect([...ticks$.values()]).toEqual([1, 2]);
      expect([...ticks$.entries()]).toEqual([
        ['a', 1],
        ['b', 2],
      ]);
      expect([...ticks$]).toEqual([
        ['a', 1],
        ['b', 2],
      ]);
      expect(visited).toEqual(['a=1', 'b=2']);
    });

    it('never makes the pod a dependency: a reader of size, has or the iterators is not woken', () => {
      const ticks$ = refPod(new Map([['a', 1]]));
      let runs = 0;
      satellite(() => {
        ticks$.size;
        ticks$.has('b');
        [...ticks$.values()];
        ticks$.forEach(() => {});
        runs += 1;
      });

      ticks$.set('b', 2);
      ticks$.delete('a');

      expect(runs).toBe(1);
      expect(ticks$.size).toBe(1);
    });

    it('is nothing for any other name, and push and remove are no methods of it', () => {
      const ticks$ = refPod(new Map([['size', 1]])) as unknown as Record<string, unknown>;

      expect(ticks$.someName).toBeUndefined();
      expect(ticks$.push).toBeUndefined();
      expect(ticks$.add).toBeUndefined();
      expect(typeof ticks$.peek).toBe('function');
      expect(typeof ticks$.onChange).toBe('function');
    });
  });

  describe('writes', () => {
    it('writes an entry with set(key, value), and returns the pod', () => {
      const handlers$ = refPod(handlers());
      const onClose = () => 'closed';

      expect(handlers$.set('close', onClose).set('open', () => 'opened')).toBe(handlers$);

      expect(handlers$.peek().get('close')).toBe(onClose);
      expect(handlers$.size).toBe(3);
    });

    it('deletes, clears, and replaces the whole Map with set(map) and set(updater)', () => {
      const ticks$ = refPod(new Map([['a', 1]]));

      expect(ticks$.delete('a')).toBe(true);
      expect(ticks$.delete('a')).toBe(false);
      ticks$.set(new Map([['b', 2]]));
      ticks$.set((previous) => new Map([...previous, ['c', 3]]));
      expect([...ticks$.keys()]).toEqual(['b', 'c']);

      ticks$.clear();

      expect(ticks$.size).toBe(0);
    });

    it('never changes the Map it was given', () => {
      const given = new Map([['a', 1]]);
      const ticks$ = refPod(given);

      ticks$.set('b', 2);

      expect([...given.keys()]).toEqual(['a']);
    });

    it('tells an onChange listener of every write, with the Map before', () => {
      const ticks$ = refPod(new Map([['a', 1]]));
      const sizes: Array<[number, number]> = [];
      ticks$.onChange((ticks, before) => {
        sizes.push([ticks.size, before.size]);
      });

      ticks$.set('b', 2, origin('Timer'));

      expect(sizes).toEqual([[2, 1]]);
    });

    it('makes a Map of a ref pod that held none with set(key, value)', () => {
      const later$ = refPod<Map<string, number> | null>(null);

      later$.set('a', 1);

      expect(later$.peek()).toEqual(new Map([['a', 1]]));
    });

    it('is reset to the Map it was created with', () => {
      const ticks$ = refPod(new Map([['a', 1]]));
      ticks$.set('b', 2);

      restorePods();

      expect([...ticks$.keys()]).toEqual(['a']);
    });
  });

  describe('the read-only view', () => {
    it('has the reads and no set, add, delete or clear', () => {
      const ticks$ = refPod(new Map([['a', 1]]));
      const view = ticks$.readonly() as unknown as Record<string, unknown>;

      expect(ticks$.readonly().size).toBe(1);
      expect(ticks$.readonly().has('a')).toBe(true);
      expect([...ticks$.readonly().keys()]).toEqual(['a']);
      expect(view.set).toBeUndefined();
      expect(view.delete).toBeUndefined();
      expect(view.clear).toBeUndefined();
    });
  });

  describe('a Set', () => {
    it('adds, deletes and reads its members, untracked', () => {
      const seen$ = refPod(new Set<string>());
      let runs = 0;
      satellite(() => {
        seen$.has('a');
        runs += 1;
      });

      expect(seen$.add('a').add('b')).toBe(seen$);
      expect(seen$.has('a')).toBe(true);
      expect(seen$.delete('a')).toBe(true);
      expect([...seen$]).toEqual(['b']);
      expect(seen$.size).toBe(1);
      expect(runs).toBe(1);
      expect((seen$.readonly() as unknown as Record<string, unknown>).add).toBeUndefined();
    });
  });

  describe('what stays as it was', () => {
    it('keeps a ref pod of a plain object a pod of its fields, size included', () => {
      const box$ = refPod({ size: 3, label: 'crate' });

      box$.size.set(4);

      expect(box$.size.peek()).toBe(4);
      expect(readGet(box$.size)).toBeUndefined();
    });

    it('keeps an instance of a subclass of Map one value', () => {
      class Stock extends Map<string, number> {}
      const stock$ = refPod(new Stock([['bolts', 1]]));
      const next = new Stock([['nuts', 2]]);

      stock$.set(next);

      expect(stock$.peek()).toBe(next);
      expect(() => stock$.size).toThrow('an instance of a subclass of Map or Set');
      expect(() => stock$.has('nuts')).toThrow('an instance of a subclass of Map or Set');
      expect(() => stock$.set('bolts', 3)).toThrow('an instance of a subclass of Map or Set');
      expect([...stock$.peek().keys()]).toEqual(['nuts']);
    });

    it('keeps isHydrated a pod of a persisted ref pod of a Map', () => {
      const storage: StorageAdapter = { getItem: () => null, setItem: () => {} };
      const ticks$ = refPod(new Map([['a', 1]]), {
        persist: persist({ key: 'ticks', storage }),
      });

      expect(ticks$.isHydrated.get()).toBe(true);
      expect(ticks$.size).toBe(1);
    });
  });

  describe('code of ref pods that loads after the switch', () => {
    it('is given the members of a Map as it loads', async () => {
      vi.resetModules();
      const collections = await import('../src/collections');
      collections.enableMapsAndSets();
      // (A ref pod's code, loaded only now: a route's chunk that is loaded later)
      const { refPod: lateRefPod } = await import('../src/refPod');

      const ticks$ = lateRefPod(new Map([['a', 1]]));
      ticks$.set('b', 2);

      expect(ticks$.size).toBe(2);
      expect(readGet(ticks$)).toBeUndefined();
    });
  });
});
