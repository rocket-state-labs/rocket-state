import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

/** Counts the runs of a satellite after its first, which every satellite makes. */
function countRuns(read: () => unknown): { readonly count: number } {
  const counter = { count: -1 };
  satellite(() => {
    read();
    counter.count += 1;
  });
  return counter;
}

function crew(): Map<string, { name: string; rank: number }> {
  return new Map([
    ['ada', { name: 'Ada', rank: 1 }],
    ['grace', { name: 'Grace', rank: 2 }],
  ]);
}

describe('who a write to the pod of a Map or a Set wakes', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a write of one entry', () => {
    it('wakes the readers of that entry, and of no other', () => {
      const crew$ = pod(crew());
      const ada = countRuns(() => crew$.get('ada').get());
      const adaName = countRuns(() => crew$.get('ada').name.get());
      const grace = countRuns(() => crew$.get('grace').get());

      crew$.get('ada').rank.set(5);

      expect(ada.count).toBe(1);
      expect(adaName.count).toBe(0);
      expect(grace.count).toBe(0);
    });

    it('wakes the whole value and its iterators, but not size or has, when the keys stay', () => {
      const crew$ = pod(crew());
      const whole = countRuns(() => crew$.get());
      const keys = countRuns(() => [...crew$.keys()]);
      const values = countRuns(() => [...crew$.values()]);
      const entries = countRuns(() => [...crew$.entries()]);
      const iterated = countRuns(() => [...crew$]);
      const visited = countRuns(() => crew$.forEach(() => undefined));
      const size = countRuns(() => crew$.size);
      const hasAda = countRuns(() => crew$.has('ada'));

      crew$.set('ada', { name: 'Ada', rank: 9 });

      expect([whole, keys, values, entries, iterated, visited].map((run) => run.count)).toEqual([
        1, 1, 1, 1, 1, 1,
      ]);
      expect(size.count).toBe(0);
      expect(hasAda.count).toBe(0);
    });

    it('wakes size and has(key) when the key arrives', () => {
      const crew$ = pod(crew());
      const size = countRuns(() => crew$.size);
      const hasLinus = countRuns(() => crew$.has('linus'));
      const hasAda = countRuns(() => crew$.has('ada'));

      crew$.set('linus', { name: 'Linus', rank: 3 });

      expect(size.count).toBe(1);
      expect(hasLinus.count).toBe(1);
      expect(hasAda.count).toBe(0);
    });

    it('wakes size, has(key) and the entry when the key leaves', () => {
      const crew$ = pod(crew());
      const size = countRuns(() => crew$.size);
      const hasAda = countRuns(() => crew$.has('ada'));
      const ada = countRuns(() => crew$.get('ada').get());
      const grace = countRuns(() => crew$.get('grace').get());

      crew$.delete('ada');

      expect([size.count, hasAda.count, ada.count, grace.count]).toEqual([1, 1, 1, 0]);
    });

    it('wakes has(key) when a key arrives holding undefined, which leaves the entry as it read', () => {
      const flags$ = pod(new Map<string, boolean | undefined>());
      const hasDraft = countRuns(() => flags$.has('draft'));
      const draft = countRuns(() => flags$.get('draft').get());

      flags$.set('draft', undefined);

      expect(hasDraft.count).toBe(1);
      expect(draft.count).toBe(0);
    });

    it('wakes nobody for a value equal by Object.is', () => {
      const crew$ = pod(crew());
      const ada = crew$.get().get('ada');
      const whole = countRuns(() => crew$.get());
      const entry = countRuns(() => crew$.get('ada').get());

      crew$.set('ada', ada as { name: string; rank: number });
      crew$.get('ada').set(ada as { name: string; rank: number });
      crew$.delete('nobody');

      expect(whole.count).toBe(0);
      expect(entry.count).toBe(0);
    });

    it('wakes each reader once for a launch of many writes', () => {
      const counts$ = pod(new Map<string, number>());
      const size = countRuns(() => counts$.size);
      const whole = countRuns(() => counts$.get());

      launchPods(() => {
        counts$.set('a', 1);
        counts$.set('b', 2);
        counts$.delete('a');
      });

      expect(size.count).toBe(1);
      expect(whole.count).toBe(1);
    });
  });

  describe('a whole new Map', () => {
    it('wakes the readers of the whole value and only the entries whose value differs', () => {
      const original = crew();
      const crew$ = pod(original);
      const whole = countRuns(() => crew$.get());
      const ada = countRuns(() => crew$.get('ada').get());
      const grace = countRuns(() => crew$.get('grace').get());
      const size = countRuns(() => crew$.size);
      const hasAda = countRuns(() => crew$.has('ada'));

      crew$.set(
        new Map([
          ['ada', original.get('ada') as { name: string; rank: number }],
          ['grace', { name: 'Grace', rank: 7 }],
        ]),
      );

      expect([whole.count, ada.count, grace.count, size.count, hasAda.count]).toEqual([
        1, 0, 1, 0, 0,
      ]);
    });

    it('wakes the size and the has of the keys that came and went', () => {
      const crew$ = pod(crew());
      const size = countRuns(() => crew$.size);
      const hasAda = countRuns(() => crew$.has('ada'));
      const hasLinus = countRuns(() => crew$.has('linus'));

      crew$.set(new Map([['linus', { name: 'Linus', rank: 3 }]]));

      expect([size.count, hasAda.count, hasLinus.count]).toEqual([1, 1, 1]);
    });

    it('clear() wakes every entry that held something, the size and the has of every key', () => {
      const crew$ = pod(crew());
      const ada = countRuns(() => crew$.get('ada').get());
      const nobody = countRuns(() => crew$.get('nobody').get());
      const size = countRuns(() => crew$.size);
      const hasGrace = countRuns(() => crew$.has('grace'));

      crew$.clear();
      crew$.clear();

      expect([ada.count, nobody.count, size.count, hasGrace.count]).toEqual([1, 0, 1, 1]);
    });
  });

  describe('a Map inside an object', () => {
    it('wakes the readers of the object, and of no sibling', () => {
      const store$ = pod({ crew: crew(), title: 'Mission' });
      const store = countRuns(() => store$.get());
      const title = countRuns(() => store$.title.get());

      store$.crew.get('ada').name.set('Ada Lovelace');

      expect(store.count).toBe(1);
      expect(title.count).toBe(0);
    });
  });

  describe('the pod of a Set', () => {
    it('wakes size, has(item) and the whole value when an item arrives', () => {
      const tags$ = pod(new Set(['red']));
      const size = countRuns(() => tags$.size);
      const hasBlue = countRuns(() => tags$.has('blue'));
      const hasRed = countRuns(() => tags$.has('red'));
      const whole = countRuns(() => tags$.get());
      const values = countRuns(() => [...tags$]);

      tags$.add('blue');

      expect([size.count, hasBlue.count, hasRed.count, whole.count, values.count]).toEqual([
        1, 1, 0, 1, 1,
      ]);
    });

    it('wakes nobody for an item that is there already, or one deleted that was not', () => {
      const tags$ = pod(new Set(['red']));
      const whole = countRuns(() => tags$.get());

      tags$.add('red');
      tags$.delete('blue');

      expect(whole.count).toBe(0);
    });
  });
});
