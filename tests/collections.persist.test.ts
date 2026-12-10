import { describe, it, expect, afterEach } from 'vitest';
import { persist, pod, restorePods, type StorageAdapter } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

interface Member {
  name: string;
}

function crew(): Map<string, Member> {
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

function storedMap(entries: Array<[string, unknown]>): { __type: 'Map'; value: unknown } {
  return { __type: 'Map', value: entries };
}

/**
 * A pod of an entry and persistence: the place of an entry in a stored `Map` is its key,
 * as the place of a row in a stored list is its position (`collections/collectionPersist.ts`).
 */
describe('storage and the pods of the entries of a Map (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a pod reset while the stored value loads', () => {
    it('keeps what a field of an entry holds, inside the stored entry', async () => {
      const stored = JSON.stringify({
        crew: storedMap([
          ['ada', { name: 'Stored Ada', title: 'Countess' }],
          ['linus', { name: 'Linus' }],
        ]),
      });
      const store$ = pod(
        { crew: crew() as Map<string, Member & { title?: string }> },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );
      store$.crew.get('ada').name.set('Typed');

      store$.crew.get('ada').name.reset();
      await settle();

      expect(store$.crew.get('ada').get()).toEqual({ name: 'Ada', title: 'Countess' });
      expect([...store$.crew.keys()]).toEqual(['ada', 'linus']);
    });

    it('takes the key out of the stored Map for an entry the pod was created without', async () => {
      const stored = JSON.stringify(
        storedMap([
          ['ada', { name: 'Ada' }],
          ['linus', { name: 'Stored Linus' }],
        ]),
      );
      const crew$ = pod(crew(), {
        persist: persist({ key: 'crew', storage: laterStorage(stored) }),
      });
      crew$.set('linus', { name: 'Linus' });

      crew$.get('linus').reset();
      await settle();

      expect(crew$.has('linus')).toBe(false);
      expect([...crew$.keys()]).toEqual(['ada']);
    });

    it('stores what it holds once loading is over', async () => {
      const storage = laterStorage(JSON.stringify(storedMap([['ada', { name: 'Stored' }]])));
      const crew$ = pod(crew(), { persist: persist({ key: 'crew', storage }) });

      crew$.get('ada').reset();
      await settle();

      expect(JSON.parse(storage.written[storage.written.length - 1] as string)).toEqual(
        storedMap([['ada', { name: 'Ada' }]]),
      );
    });

    it('lays an entry of a Map inside the entry of another Map by its two keys', async () => {
      const stored = JSON.stringify(
        storedMap([
          [
            'deck',
            storedMap([
              ['ada', 'Stored Ada'],
              ['grace', 'Stored Grace'],
            ]),
          ],
        ]),
      );
      const ship$ = pod(new Map([['deck', new Map([['ada', 'Ada']])]]), {
        persist: persist({ key: 'ship', storage: laterStorage(stored) }),
      });
      ship$.get('deck').set('ada', 'Typed');

      ship$.get('deck').get('ada').reset();
      await settle();

      expect([...ship$.get('deck').get()]).toEqual([
        ['ada', 'Ada'],
        ['grace', 'Stored Grace'],
      ]);
    });

    it('loads a stored Map whole where no pod of an entry was reset', async () => {
      const stored = JSON.stringify(storedMap([['linus', { name: 'Linus' }]]));
      const crew$ = pod(crew(), {
        persist: persist({ key: 'crew', storage: laterStorage(stored) }),
      });

      await settle();

      expect([...crew$.keys()]).toEqual(['linus']);
    });
  });

  describe('a pod restorePods({ except }) left out while the stored value loads', () => {
    it('takes what was stored for its key', async () => {
      const stored = JSON.stringify({
        crew: storedMap([['ada', { name: 'Stored Ada' }]]),
        title: 'Stored',
      });
      const store$ = pod(
        { crew: crew(), title: 'Mission' },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );
      store$.title.set('Typed');

      restorePods({ except: [store$.crew.get('ada')] });
      await settle();

      expect(store$.title.get()).toBe('Mission');
      expect(store$.crew.get('ada').name.get()).toBe('Stored Ada');
      // (The reset kept the Map, the place it could keep: its other entries are as they were)
      expect(store$.crew.get('grace').name.get()).toBe('Grace');
    });

    it('makes a Map where the reset value has none and one was stored', async () => {
      const stored = JSON.stringify({
        crew: storedMap([['ada', { name: 'Stored Ada' }]]),
        title: 'Stored',
      });
      const store$ = pod(
        { crew: null as Map<string, Member> | null, title: 'Mission' },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );
      store$.title.set('Typed');

      restorePods({ except: [store$.crew.get('ada')] });
      await settle();

      expect(store$.crew.get()).toEqual(new Map([['ada', { name: 'Stored Ada' }]]));
      expect(store$.title.get()).toBe('Mission');
    });

    it('keeps what it holds where nothing was stored for its key', async () => {
      const stored = JSON.stringify({ crew: storedMap([]), title: 'Stored' });
      const store$ = pod(
        { crew: crew(), title: 'Mission' },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );
      store$.crew.get('ada').name.set('Typed');

      restorePods({ except: [store$.crew.get('ada')] });
      await settle();

      expect(store$.crew.has('ada')).toBe(false);
    });
  });

  describe('places that are no Map', () => {
    it('leaves a stored value as it is where it holds no Map on the way to the pod', async () => {
      const stored = JSON.stringify({ crew: null, title: 'Stored' });
      const store$ = pod(
        { crew: crew() as Map<string, Member> | null, title: 'Mission' },
        { persist: persist({ key: 'store', storage: laterStorage(stored) }) },
      );

      store$.crew.get('ada').reset();
      await settle();

      expect(store$.crew.get()).toBeNull();
      expect(store$.title.get()).toBe('Stored');
    });

    it('lays a field of a plain object as before, with the switch on', async () => {
      const stored = JSON.stringify({ profile: { name: 'Stored', city: 'Paris' } });
      const user$ = pod(
        { profile: { name: 'Ada', city: 'London' } },
        { persist: persist({ key: 'user', storage: laterStorage(stored) }) },
      );
      user$.profile.name.set('Typed');

      user$.profile.name.reset();
      await settle();

      expect(user$.profile.get()).toEqual({ name: 'Ada', city: 'Paris' });
    });

    it('touches a row of a stored list only at a position both lists have', async () => {
      const stored = JSON.stringify({ rows: [{ done: true }] });
      const list$ = pod(
        { rows: [{ done: false }, { done: false }] },
        { persist: persist({ key: 'list', storage: laterStorage(stored) }) },
      );

      list$.rows[1].done.reset();
      await settle();

      expect(list$.rows.get()).toEqual([{ done: true }]);
    });

    it('takes a key away from a stored object where the pod holds nothing there', async () => {
      const stored = JSON.stringify({ session: { token: 'stored' } });
      const auth$ = pod<{ session: { token?: string } | null }>(
        { session: null },
        { persist: persist({ key: 'auth', storage: laterStorage(stored) }) },
      );

      (auth$.session as unknown as { token: { reset(): void } }).token.reset();
      await settle();

      expect(auth$.session.get()).toEqual({});
    });
  });
});
