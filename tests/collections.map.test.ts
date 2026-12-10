import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

interface User {
  name: string;
  tags: string[];
}

function usersMap(): Map<string, User> {
  return new Map([
    ['u1', { name: 'Ada', tags: ['math'] }],
    ['u2', { name: 'Grace', tags: [] }],
  ]);
}

describe('the pod of a Map (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('reads', () => {
    it('get() is the Map, and get(key) the pod of an entry', () => {
      const users = usersMap();
      const users$ = pod(users);

      expect(users$.get()).toBe(users);
      expect(users$.get('u1').get()).toBe(users.get('u1'));
      expect(users$.get('u1').name.get()).toBe('Ada');
      expect(users$.get('u1').tags[0].get()).toBe('math');
    });

    it('gives the same entry pod every time, to any depth', () => {
      const users$ = pod(usersMap());

      expect(users$.get('u1')).toBe(users$.get('u1'));
      expect(users$.get('u1').name).toBe(users$.get('u1').name);
    });

    it('reads size, has, keys, values, entries, forEach and the iterator as a Map does', () => {
      const users$ = pod(usersMap());
      const visited: string[] = [];

      users$.forEach((user, key, map) => {
        visited.push(`${key}:${user.name}:${map.size}`);
      });

      expect(users$.size).toBe(2);
      expect(users$.has('u1')).toBe(true);
      expect(users$.has('u9')).toBe(false);
      expect([...users$.keys()]).toEqual(['u1', 'u2']);
      expect([...users$.values()].map((user) => user.name)).toEqual(['Ada', 'Grace']);
      expect([...users$.entries()].map(([key]) => key)).toEqual(['u1', 'u2']);
      expect([...users$].map(([key, user]) => `${key}=${user.name}`)).toEqual([
        'u1=Ada',
        'u2=Grace',
      ]);
      expect(visited).toEqual(['u1:Ada:2', 'u2:Grace:2']);
    });

    it('gives an entry pod of a key that is not there, which reads undefined', () => {
      const users$ = pod(usersMap());

      expect(users$.get('u9').get()).toBeUndefined();
      expect(users$.get('u9').name.get()).toBeUndefined();
    });

    it('peek() is the Map, untracked', () => {
      const users = usersMap();
      const users$ = pod(users);

      expect(users$.peek()).toBe(users);
    });
  });

  describe('keys are told apart as a Map tells them', () => {
    it('tells 1 from "1"', () => {
      const labels$ = pod(
        new Map<number | string, string>([
          [1, 'number'],
          ['1', 'text'],
        ]),
      );

      expect(labels$.get(1).get()).toBe('number');
      expect(labels$.get('1').get()).toBe('text');
      expect(labels$.get(1)).not.toBe(labels$.get('1'));

      labels$.get(1).set('one');

      expect(labels$.get().get(1)).toBe('one');
      expect(labels$.get().get('1')).toBe('text');
    });

    it('takes objects as keys', () => {
      const ada = { id: 'ada' };
      const grace = { id: 'grace' };
      const scores$ = pod(
        new Map([
          [ada, 1],
          [grace, 2],
        ]),
      );

      scores$.get(ada).set(10);
      scores$.set(grace, 20);

      expect(scores$.get().get(ada)).toBe(10);
      expect(scores$.get(grace).get()).toBe(20);
      expect(scores$.get({ id: 'ada' }).get()).toBeUndefined();
    });

    it('takes NaN as a key', () => {
      const values$ = pod(new Map([[Number.NaN, 'not a number']]));

      expect(values$.get(Number.NaN).get()).toBe('not a number');
      expect(values$.has(Number.NaN)).toBe(true);
    });

    it('reaches the keys "size", "get", "set" and "has" by get(key) like any other', () => {
      const words$ = pod(
        new Map([
          ['size', 'large'],
          ['get', 'fetch'],
          ['set', 'put'],
          ['has', 'owns'],
        ]),
      );

      expect(words$.get('size').get()).toBe('large');
      expect(words$.get('get').get()).toBe('fetch');
      words$.get('set').set('place');
      expect(words$.get().get('set')).toBe('place');
      expect(words$.size).toBe(4);
    });

    it('gives no entry by name: map$.someName is no pod', () => {
      const words$ = pod(new Map([['typo', 'value']]));

      expect((words$ as unknown as Record<string, unknown>).typo).toBeUndefined();
      expect((words$ as unknown as Record<string, unknown>).push).toBeUndefined();
      expect((words$ as unknown as Record<string, unknown>).add).toBeUndefined();
      expect((words$ as unknown as Record<string, unknown>).isHydrated).toBeUndefined();
    });
  });

  describe('writes', () => {
    it('set(key, value) writes one entry and returns the pod', () => {
      const users$ = pod(usersMap());

      const returned = users$.set('u3', { name: 'Linus', tags: [] });

      expect(returned).toBe(users$);
      expect(users$.get().get('u3')?.name).toBe('Linus');
      expect(users$.size).toBe(3);
    });

    it('set(key, value) can be chained', () => {
      const counts$ = pod(new Map<string, number>());

      counts$.set('a', 1).set('b', 2);

      expect([...counts$.get()]).toEqual([
        ['a', 1],
        ['b', 2],
      ]);
    });

    it('writes a value of undefined as an entry', () => {
      const counts$ = pod(new Map<string, number | undefined>([['a', 1]]));

      counts$.set('b', undefined);

      expect(counts$.has('b')).toBe(true);
      expect(counts$.size).toBe(2);
    });

    it('stores a function as an entry, not as an updater', () => {
      const handlers$ = pod(new Map<string, () => string>());
      const greet = (): string => 'hello';

      handlers$.set('greet', greet);

      expect(handlers$.get().get('greet')).toBe(greet);
    });

    it('writes a field of an entry through its pod', () => {
      const users$ = pod(usersMap());

      users$.get('u1').name.set('Ada Lovelace');
      users$.get('u2').tags.push('navy');

      expect(users$.get().get('u1')?.name).toBe('Ada Lovelace');
      expect(users$.get().get('u2')?.tags).toEqual(['navy']);
    });

    it('adds a missing key through its entry pod', () => {
      const users$ = pod(usersMap());

      users$.get('u3').name.set('Linus');

      expect(users$.get().get('u3')).toEqual({ name: 'Linus' });
      expect(users$.size).toBe(3);
    });

    it('delete(key) takes the entry out and says whether it was there', () => {
      const users$ = pod(usersMap());
      const ada$ = users$.get('u1');

      expect(users$.delete('u1')).toBe(true);
      expect(users$.delete('u1')).toBe(false);

      expect([...users$.keys()]).toEqual(['u2']);
      expect(ada$.get()).toBeUndefined();
    });

    it('an entry pod kept after a delete writes the key again', () => {
      const users$ = pod(usersMap());
      const ada$ = users$.get('u1');
      users$.delete('u1');

      ada$.set({ name: 'Ada', tags: [] });

      expect(users$.get().get('u1')?.name).toBe('Ada');
    });

    it('clear() empties the Map', () => {
      const users$ = pod(usersMap());

      users$.clear();

      expect(users$.size).toBe(0);
      expect(users$.get().size).toBe(0);
      expect(users$.get('u1').get()).toBeUndefined();
    });

    it('set(map) and set(updater) replace the whole value', () => {
      const counts$ = pod(new Map([['a', 1]]));

      counts$.set(new Map([['b', 2]]));
      counts$.set((counts) => new Map([...counts, ['c', 3]]));

      expect([...counts$.get()]).toEqual([
        ['b', 2],
        ['c', 3],
      ]);
    });

    it('set(map, undefined) replaces the whole value: generic code passes an origin it may not have', () => {
      const counts$ = pod(new Map([['a', 1]]));

      counts$.set(new Map([['b', 2]]), undefined);

      expect([...counts$.get()]).toEqual([['b', 2]]);
    });

    it('writes a Map of Maps', () => {
      const grid$ = pod(new Map([['row1', new Map([['a', 1]])]]));

      grid$.get('row1').set('b', 2);
      grid$.get('row1').get('a').set(10);
      grid$.set('row2', new Map([['z', 26]]));

      expect(grid$.get().get('row1')).toEqual(
        new Map([
          ['a', 10],
          ['b', 2],
        ]),
      );
      expect(grid$.get('row2').get('z').get()).toBe(26);
    });

    it('writes a Map inside an object, and the object around it', () => {
      const store$ = pod({ users: new Map<string, { name: string }>(), size: 3 });

      store$.users.set('u1', { name: 'Ada' });
      store$.users.get('u1').name.set('Ada Lovelace');
      store$.size.set(4);

      expect(store$.get().users.get('u1')).toEqual({ name: 'Ada Lovelace' });
      expect(store$.get().size).toBe(4);
    });
  });

  describe('copies, never changes', () => {
    it('never changes the Map the app gave', () => {
      const users = usersMap();
      const users$ = pod(users);

      users$.set('u3', { name: 'Linus', tags: [] });
      users$.get('u1').name.set('Ada Lovelace');
      users$.delete('u2');
      users$.clear();

      expect([...users.keys()]).toEqual(['u1', 'u2']);
      expect(users.get('u1')?.name).toBe('Ada');
    });

    it('never changes a Map it handed out', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const handedOut = counts$.get();

      counts$.set('b', 2);
      const handedOutAgain = counts$.get();
      counts$.set('c', 3);
      counts$.delete('a');

      expect([...handedOut]).toEqual([['a', 1]]);
      expect([...handedOutAgain]).toEqual([
        ['a', 1],
        ['b', 2],
      ]);
    });

    it('gives another Map after a change, and the same Map while nothing changed', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const before = counts$.get();

      counts$.set('a', 1);
      expect(counts$.get()).toBe(before);

      counts$.set('a', 2);
      expect(counts$.get()).not.toBe(before);
    });

    it('copies the Map once for a thousand writes that nobody reads in between', () => {
      const counts$ = pod(new Map<number, number>());
      const handedOut = counts$.get();

      for (let index = 0; index < 1000; index += 1) {
        counts$.set(index, index);
      }
      const afterAll = counts$.get();
      for (let index = 0; index < 1000; index += 1) {
        counts$.set(index, index + 1);
      }

      expect(handedOut.size).toBe(0);
      expect(afterAll.get(999)).toBe(999);
      expect(counts$.get().get(999)).toBe(1000);
    });

    it('does not keep a copy it handed to a reader', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const seen: Array<Map<string, number>> = [];
      satellite(() => {
        seen.push(counts$.get());
      });

      counts$.set('b', 2);
      counts$.set('c', 3);

      expect(seen.map((counts) => counts.size)).toEqual([1, 2, 3]);
    });
  });
});
