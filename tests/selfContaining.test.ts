import { describe, it, expect, afterEach } from 'vitest';
import { pod, persist, satellite, launchPods, restorePods } from '../src';
import { reducerPod } from '../src/reducer';
import type { StorageAdapter } from '../src/types';

interface Loop {
  name: string;
  self?: Loop;
}

/** An object whose `self` is the object itself. */
function buildLoop(name: string): Loop {
  const loop: Loop = { name };
  loop.self = loop;
  return loop;
}

interface Counter {
  count: number;
  me?: Counter;
  again?: Counter;
}

function createMemoryStorage(): StorageAdapter & { stored: Map<string, string> } {
  const stored = new Map<string, string>();
  return {
    stored,
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => {
      stored.set(key, value);
    },
  };
}

describe('a value that contains itself', () => {
  afterEach(() => {
    restorePods();
  });

  describe('in a pod', () => {
    it('is stored and given back as the very object it is', () => {
      const loop = buildLoop('loop');
      const state$ = pod<{ value: Loop | null }>({ value: null });

      state$.value.set(loop);

      expect(state$.value.get()).toBe(loop);
      expect(state$.value.peek()?.self).toBe(loop);
    });

    it('can be the first value of a pod', () => {
      const loop = buildLoop('loop');

      expect(pod(loop).get()).toBe(loop);
    });

    it('is read through child pods as many levels down as asked', () => {
      const state$ = pod({ value: buildLoop('loop') });

      expect(state$.value.self.self.self.name.get()).toBe('loop');
    });

    it('is left as it was by a write through it, which changes a copy of the path', () => {
      const loop = buildLoop('loop');
      const state$ = pod({ value: loop });

      state$.value.self.name.set('renamed');

      // The object given to the pod is never changed
      expect(loop.name).toBe('loop');
      expect(loop.self).toBe(loop);
      // The stored value is a copy down to the name that was written
      const stored = state$.value.peek();
      expect(stored).not.toBe(loop);
      expect(stored.name).toBe('loop');
      expect(stored.self?.name).toBe('renamed');
      // Below the written level the copy still points at the object it was copied from
      expect(stored.self?.self).toBe(loop);
    });

    it('wakes a satellite that reads through it when that path is written', () => {
      const state$ = pod({ value: buildLoop('loop') });
      const seenNames: Array<string | undefined> = [];
      const [stop] = satellite(() => {
        seenNames.push(state$.value.self.name.get());
      });

      state$.value.self.name.set('renamed');
      stop();

      expect(seenNames).toEqual(['loop', 'renamed']);
    });

    it('is replaced by another such value while child pods of it are in use', () => {
      const state$ = pod({ value: buildLoop('first') });
      const name$ = state$.value.self.self.name;
      expect(name$.get()).toBe('first');

      state$.value.set(buildLoop('second'));

      expect(name$.get()).toBe('second');
    });

    it('wakes nobody when the same object is set again', () => {
      const loop = buildLoop('loop');
      const state$ = pod({ value: loop });
      let runs = 0;
      const [stop] = satellite(() => {
        state$.value.self.name.get();
        runs += 1;
      });

      state$.value.set(loop);
      stop();

      expect(runs).toBe(1);
    });

    it('is put back by restorePods()', () => {
      const loop = buildLoop('loop');
      const state$ = pod({ value: loop });
      state$.value.self.name.set('renamed');

      restorePods();

      expect(state$.value.get()).toBe(loop);
    });
  });

  describe('as the item of a list', () => {
    it('keeps its pod when another item is removed', () => {
      const first = buildLoop('first');
      const second = buildLoop('second');
      const third = buildLoop('third');
      const list$ = pod([first, second, third]);
      const third$ = list$[2];

      list$.remove((item) => item === second);

      expect(list$.get()).toEqual([first, third]);
      expect(list$[1]).toBe(third$);
      expect(third$.self.name.get()).toBe('third');
    });

    it('is written inside one launch like any other item', () => {
      const list$ = pod([buildLoop('first'), buildLoop('second')]);

      launchPods(() => {
        list$[0].name.set('one');
        list$[1].name.set('two');
        list$.push(buildLoop('third'));
      });

      expect(list$.get().map((item) => item.name)).toEqual(['one', 'two', 'third']);
    });
  });

  describe('where a deep copy is asked for', () => {
    it('is copied by snapshot() as a value that contains itself', () => {
      const loop = buildLoop('loop');
      const state$ = pod({ value: loop });

      const copy = state$.snapshot();

      expect(copy.value).not.toBe(loop);
      expect(copy.value.name).toBe('loop');
      expect(copy.value.self).toBe(copy.value);
    });

    it('is put back by restore() with its loop intact', () => {
      const state$ = pod<{ value: Loop | number }>({ value: buildLoop('loop') });
      const savepoint = state$.snapshot();

      state$.value.set(1);
      state$.restore(savepoint);

      const restored = state$.value.get() as Loop;
      expect(restored.self).toBe(restored);
    });

    it('is copied by snapshot() again once a write has taken the loop out of the stored value', () => {
      const state$ = pod({ value: buildLoop('loop') });

      state$.value.self.set(undefined);

      expect(state$.snapshot()).toEqual({ value: { name: 'loop', self: undefined } });
    });
  });

  describe('in a persisted pod', () => {
    it('is stored in the pod without an error, and not written to storage', () => {
      const storage = createMemoryStorage();
      const state$ = pod<{ value: Loop | null }>(
        { value: null },
        { persist: persist({ key: 'loop', storage }) },
      );
      const loop = buildLoop('loop');

      expect(() => state$.value.set(loop)).not.toThrow();

      expect(state$.value.get()).toBe(loop);
      expect(storage.stored.has('loop')).toBe(false);
    });

    it('keeps what storage held before, and is written again when the value can be', () => {
      const storage = createMemoryStorage();
      const state$ = pod<{ value: Loop | string }>(
        { value: 'start' },
        { persist: persist({ key: 'loop', storage }) },
      );
      state$.value.set('saved');
      const storedBefore = storage.stored.get('loop');

      state$.value.set(buildLoop('loop'));
      expect(storage.stored.get('loop')).toBe(storedBefore);

      state$.value.set('saved again');
      expect(storage.stored.get('loop')).toBe(JSON.stringify({ value: 'saved again' }));
    });
  });

  describe('as the state of a reducer pod', () => {
    function createCounter() {
      return reducerPod<Counter, { type: 'ADD' }>(
        (state) => {
          const next: Counter = { count: state.count + 1 };
          next.me = next;
          return next;
        },
        { count: 0 },
      );
    }

    it('is stored when the state before did not contain itself', () => {
      const counter$ = createCounter();

      counter$.dispatch((type) => ({ type: type.ADD }));

      expect(counter$.count.get()).toBe(1);
      expect(counter$.me.count.get()).toBe(1);
    });

    it('is stored, without walking it endlessly, when the state before contained itself too', () => {
      const counter$ = createCounter();
      counter$.dispatch((type) => ({ type: type.ADD }));

      expect(() => counter$.dispatch((type) => ({ type: type.ADD }))).not.toThrow();

      expect(counter$.count.get()).toBe(2);
      expect(counter$.me.count.get()).toBe(2);
      expect(counter$.me.me.me.count.get()).toBe(2);
    });

    it('wakes a reader of a changed leaf once per dispatch', () => {
      const counter$ = createCounter();
      const seenCounts: number[] = [];
      const [stop] = satellite(() => {
        seenCounts.push(counter$.count.get());
      });

      counter$.dispatch((type) => ({ type: type.ADD }));
      counter$.dispatch((type) => ({ type: type.ADD }));
      counter$.dispatch((type) => ({ type: type.ADD }));
      stop();

      expect(seenCounts).toEqual([0, 1, 2, 3]);
    });

    it('is stored when it contains itself under two keys', () => {
      const counter$ = reducerPod<Counter, { type: 'ADD' }>(
        (state) => {
          const next: Counter = { count: state.count + 1 };
          next.me = next;
          next.again = next;
          return next;
        },
        { count: 0 },
      );

      counter$.dispatch((type) => ({ type: type.ADD }));
      counter$.dispatch((type) => ({ type: type.ADD }));
      counter$.dispatch((type) => ({ type: type.ADD }));

      expect(counter$.count.get()).toBe(3);
      expect(counter$.me.again.count.get()).toBe(3);
    });

    it('is stored when two objects of it contain each other', () => {
      interface Pair {
        count: number;
        partner?: Pair;
      }
      const pair$ = reducerPod<Pair, { type: 'ADD' }>(
        (state) => {
          const left: Pair = { count: state.count + 1 };
          const right: Pair = { count: state.count + 101, partner: left };
          left.partner = right;
          return left;
        },
        { count: 0 },
      );

      pair$.dispatch((type) => ({ type: type.ADD }));
      pair$.dispatch((type) => ({ type: type.ADD }));

      expect(pair$.count.get()).toBe(2);
      expect(pair$.partner.count.get()).toBe(102);
      expect(pair$.partner.partner.count.get()).toBe(2);
    });

    it('still compares an ordinary state leaf by leaf after a state that contained itself', () => {
      const state$ = reducerPod<{ left: number; right: number; me?: unknown }, { next: object }>(
        (_state, action) => action.next as { left: number; right: number },
        { left: 0, right: 0 },
      );
      const loop: { left: number; right: number; me?: unknown } = { left: 1, right: 1 };
      loop.me = loop;
      state$.dispatch(() => ({ next: loop }));
      state$.dispatch(() => ({ next: { left: 1, right: 1 } }));
      let rightRuns = 0;
      const [stop] = satellite(() => {
        state$.right.get();
        rightRuns += 1;
      });

      state$.dispatch(() => ({ next: { left: 2, right: 1 } }));
      stop();

      expect(state$.left.get()).toBe(2);
      expect(rightRuns).toBe(1);
    });
  });
});
