import { describe, it, expect, afterEach } from 'vitest';
import {
  launchPods,
  origin,
  persist,
  pod,
  restorePods,
  satellite,
  type StorageAdapter,
} from '../src';
import { enableMapsAndSets } from '../src/collections';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

enableMapsAndSets();

function crew(): Map<string, { name: string }> {
  return new Map([
    ['ada', { name: 'Ada' }],
    ['grace', { name: 'Grace' }],
  ]);
}

/** A storage that answers later, and what it was given. */
function laterStorage(storedText: string | null): StorageAdapter & { written: string[] } {
  const written: string[] = [];
  return {
    written,
    getItem: () => Promise.resolve(storedText),
    setItem: (_key: string, text: string) => {
      written.push(text);
    },
  };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

describe('reset, restore and storage of the pod of a Map (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('entry$.reset()', () => {
    it('puts the entry back as the Map the pod was created with has it', () => {
      const crew$ = pod(crew());
      crew$.get('ada').name.set('Ada Lovelace');

      crew$.get('ada').reset();

      expect(crew$.get().get('ada')).toEqual({ name: 'Ada' });
      expect(crew$.get().get('grace')).toEqual({ name: 'Grace' });
    });

    it('takes the key out when the Map the pod was created with had none', () => {
      const crew$ = pod(crew());
      crew$.set('linus', { name: 'Linus' });

      crew$.get('linus').reset();

      expect([...crew$.keys()]).toEqual(['ada', 'grace']);
    });

    it('puts back a key that was deleted', () => {
      const crew$ = pod(crew());
      crew$.delete('ada');

      crew$.get('ada').reset();

      expect(crew$.get('ada').name.get()).toBe('Ada');
    });

    it('puts back a field of an entry', () => {
      const crew$ = pod(crew());
      crew$.get('ada').name.set('Ada Lovelace');

      crew$.get('ada').name.reset();

      expect(crew$.get('ada').name.get()).toBe('Ada');
    });

    it('writes nothing for an entry of a pod that holds no Map now', () => {
      const crew$ = pod<Map<string, { name: string }> | null>(crew());
      const ada$ = crew$.get('ada');
      crew$.set(null);

      ada$.reset();

      expect(crew$.get()).toBeNull();
    });

    it('wakes nobody when the entry holds its first value already', () => {
      const crew$ = pod(crew());
      let runs = 0;
      satellite(() => {
        runs += 1;
        crew$.get();
      });

      crew$.get('ada').reset();

      expect(runs).toBe(1);
    });
  });

  describe('the whole pod', () => {
    it('reset() gives back the Map it was created with, and the entry pods follow', () => {
      const original = crew();
      const crew$ = pod(original);
      const ada$ = crew$.get('ada');
      crew$.set('linus', { name: 'Linus' });
      ada$.name.set('Ada Lovelace');

      crew$.reset();

      expect(crew$.get()).toBe(original);
      expect(ada$.name.get()).toBe('Ada');
      expect(crew$.size).toBe(2);
    });

    it('snapshot() is a deep copy, and restore() writes it back', () => {
      const original = crew();
      const crew$ = pod(original);
      const snapshot = crew$.snapshot();
      crew$.get('ada').name.set('Ada Lovelace');

      expect(snapshot).not.toBe(original);
      expect(snapshot.get('ada')).not.toBe(original.get('ada'));
      expect(snapshot.get('ada')).toEqual({ name: 'Ada' });

      crew$.restore(snapshot);

      expect(crew$.get('ada').name.get()).toBe('Ada');
    });

    it('hydrate() loads a Map whose entries the entry pods follow by key', () => {
      const crew$ = pod(crew());
      const grace$ = crew$.get('grace');

      crew$.hydrate(new Map([['grace', { name: 'Grace Hopper' }]]));

      expect(grace$.name.get()).toBe('Grace Hopper');
      expect(crew$.get('ada').get()).toBeUndefined();
    });
  });

  describe('restorePods()', () => {
    it('resets a Map pod that was written', () => {
      const crew$ = pod(crew());
      crew$.set('linus', { name: 'Linus' });

      restorePods();

      expect(crew$.size).toBe(2);
    });

    it('only: [entry$] resets that entry', () => {
      const crew$ = pod(crew());
      crew$.get('ada').name.set('Ada Lovelace');
      crew$.get('grace').name.set('Grace Hopper');

      restorePods({ only: [crew$.get('ada')] });

      expect(crew$.get('ada').name.get()).toBe('Ada');
      expect(crew$.get('grace').name.get()).toBe('Grace Hopper');
    });

    it('except: [entry$] keeps the whole Map, as a row keeps its whole list', () => {
      const store$ = pod({ crew: crew(), title: 'Mission' });
      store$.crew.get('ada').name.set('Ada Lovelace');
      store$.crew.set('linus', { name: 'Linus' });
      store$.title.set('Apollo');

      restorePods({ except: [store$.crew.get('ada')] });

      expect(store$.title.get()).toBe('Mission');
      expect(store$.crew.get('ada').name.get()).toBe('Ada Lovelace');
      expect(store$.crew.has('linus')).toBe(true);
    });

    it('except: [entry$] of a root Map leaves the root as it is', () => {
      const crew$ = pod(crew());
      crew$.set('linus', { name: 'Linus' });

      restorePods({ except: [crew$.get('ada')] });

      expect(crew$.size).toBe(3);
    });
  });

  describe('persist', () => {
    it('stores a Map in the form it always had, and loads it back', async () => {
      const storage = laterStorage(null);
      const crew$ = pod(crew(), { persist: persist({ key: 'crew', storage }) });
      await settle();

      crew$.get('ada').name.set('Ada Lovelace');
      await settle();

      expect(JSON.parse(storage.written[storage.written.length - 1] as string)).toEqual({
        __type: 'Map',
        value: [
          ['ada', { name: 'Ada Lovelace' }],
          ['grace', { name: 'Grace' }],
        ],
      });
    });

    it('keeps the entry pods a reader holds, by key, when the stored Map loads', async () => {
      const stored = JSON.stringify({
        __type: 'Map',
        value: [['grace', { name: 'Grace Hopper' }]],
      });
      const crew$ = pod(crew(), {
        persist: persist({ key: 'crew', storage: laterStorage(stored) }),
      });
      const grace$ = crew$.get('grace');
      const names: string[] = [];
      satellite(() => {
        names.push(String(grace$.name.get()));
      });

      await settle();

      expect(crew$.get('grace')).toBe(grace$);
      expect(names).toEqual(['Grace', 'Grace Hopper']);
      expect(crew$.has('ada')).toBe(false);
    });

    it('keeps what an entry reset while loading holds, for its key, inside the stored Map', async () => {
      const stored = JSON.stringify({
        crew: { __type: 'Map', value: [['ada', { name: 'Stored Ada' }]] },
        title: 'Stored',
      });
      const store$ = pod(
        { crew: crew(), title: 'Mission' },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );
      store$.crew.get('ada').name.set('Typed while loading');

      store$.crew.get('ada').reset();
      await settle();

      expect(store$.title.get()).toBe('Stored');
      expect(store$.crew.get('ada').name.get()).toBe('Ada');
      // (The rest of the Map is what was stored: it had no `grace`)
      expect(store$.crew.has('grace')).toBe(false);
    });
  });

  describe('persist, more shapes', () => {
    it('loads the stored root Map around an entry of it that was reset while loading', async () => {
      const stored = JSON.stringify({ __type: 'Map', value: [['ada', { name: 'Stored Ada' }]] });
      const crew$ = pod(crew(), {
        persist: persist({ key: 'crew', storage: laterStorage(stored) }),
      });
      crew$.set('linus', { name: 'Linus' });

      crew$.get('ada').reset();
      await settle();

      expect([...crew$.keys()]).toEqual(['ada']);
      expect(crew$.get('ada').name.get()).toBe('Ada');
    });

    it('stores a Set in the form it always had, and loads it back into the pod', async () => {
      const storage = laterStorage(JSON.stringify({ __type: 'Set', value: ['red', 'blue'] }));
      const tags$ = pod(new Set<string>(), { persist: persist({ key: 'tags', storage }) });
      const hasBlue: boolean[] = [];
      satellite(() => {
        hasBlue.push(tags$.has('blue'));
      });
      await settle();

      tags$.add('green');
      await settle();

      expect(hasBlue).toEqual([false, true]);
      expect(JSON.parse(storage.written[storage.written.length - 1] as string)).toEqual({
        __type: 'Set',
        value: ['red', 'blue', 'green'],
      });
    });
  });

  describe('listeners, origins and launches', () => {
    it('onChange is given the Map before as the previous value', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const calls: Array<[number[], number[]]> = [];
      counts$.onChange((counts, countsBefore) => {
        calls.push([[...counts.values()], [...countsBefore.values()]]);
      });

      counts$.set('b', 2);
      counts$.get('a').set(10);

      expect(calls).toEqual([
        [[1, 2], [1]],
        [
          [10, 2],
          [1, 2],
        ],
      ]);
    });

    it('a listener of an entry is given its values', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const calls: Array<[number, number]> = [];
      counts$.get('a').onChange((count, countBefore) => {
        calls.push([count, countBefore]);
      });

      counts$.set('a', 2);
      counts$.delete('a');

      expect(calls).toEqual([
        [2, 1],
        [undefined as unknown as number, 2],
      ]);
    });

    it('reports the origin of an entry write, a delete, an add and a clear', () => {
      const origins: unknown[] = [];
      listenForDevToolsEvents((event) => {
        origins.push(event.origin);
      });
      const counts$ = pod(new Map([['a', 1]]), { identify: 'Counts' });
      const tags$ = pod(new Set(['red']), { identify: 'Tags' });

      counts$.set('b', 2, origin('Add button'));
      counts$.delete('a', origin('Delete button'));
      tags$.add('blue', origin('Tag picker'));
      tags$.clear(origin('Clear button'));

      expect(origins).toEqual(['Add button', 'Delete button', 'Tag picker', 'Clear button']);
    });

    it('wakes a reader once for a launch of entry writes', () => {
      const counts$ = pod(new Map<string, number>());
      const sizes: number[] = [];
      satellite(() => {
        sizes.push(counts$.size);
      });

      launchPods(() => {
        counts$.set('a', 1);
        counts$.set('b', 2);
      });

      expect(sizes).toEqual([0, 2]);
    });

    it('applies the comparator to set(map), and not to the write of an entry', () => {
      const sameSize = (next: Map<string, number>, previous: Map<string, number>): boolean =>
        next.size !== previous.size;
      const counts$ = pod(new Map([['a', 1]]), sameSize);

      counts$.set(new Map([['b', 2]]));
      expect(counts$.get().has('a')).toBe(true);

      counts$.set('a', 5);
      expect(counts$.get().get('a')).toBe(5);
    });
  });
});
