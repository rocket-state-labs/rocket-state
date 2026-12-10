import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { asyncPod } from '../src/async';
import { reducerPod } from '../src/reducer';

enableMapsAndSets();

/** Reaches a name the types do not offer, as plain JavaScript can. */
function memberOf(pod$: object, name: string): unknown {
  return (pod$ as Record<string, unknown>)[name];
}

const SUBCLASS_IS_ONE_VALUE =
  'Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)';

describe('the pod of a Map or a Set, in every shape (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a read-only view', () => {
    it('has the reads, and a read-only pod per entry', () => {
      const crew$ = pod(new Map([['ada', { name: 'Ada' }]]));
      const view$ = crew$.readonly();

      expect(view$.get('ada').name.get()).toBe('Ada');
      expect(view$.size).toBe(1);
      expect(view$.has('ada')).toBe(true);
      expect([...view$.keys()]).toEqual(['ada']);
      expect(memberOf(view$.get('ada'), 'set')).toBeUndefined();
      expect(memberOf(view$.get('ada').name, 'set')).toBeUndefined();
    });

    it('has no set, delete, clear or add: they are not there, not functions that throw', () => {
      const view$ = pod(new Map([['a', 1]])).readonly();
      const tagsView$ = pod(new Set(['red'])).readonly();

      for (const name of ['set', 'delete', 'clear', 'reset', 'hydrate']) {
        expect(memberOf(view$, name), name).toBeUndefined();
      }
      for (const name of ['set', 'add', 'delete', 'clear']) {
        expect(memberOf(tagsView$, name), name).toBeUndefined();
      }
    });

    it('follows the writes made to the pod', () => {
      const counts$ = pod(new Map([['a', 1]]));
      const view$ = counts$.readonly();
      const seen: number[] = [];
      satellite(() => {
        seen.push(view$.get('a').get());
      });

      counts$.set('a', 2);

      expect(seen).toEqual([1, 2]);
    });
  });

  describe('a Map that may be null', () => {
    it('reads an entry as undefined while there is no Map, and size is no member', () => {
      const prices$ = pod<Map<string, number> | null>(null);

      expect(prices$.get()).toBeNull();
      expect(prices$.get('apple').get()).toBeUndefined();
      expect(typeof memberOf(prices$, 'has')).not.toBe('function');
    });

    it('makes the Map when an entry is written while there is none', () => {
      const prices$ = pod<Map<string, number> | null>(null);
      const apple$ = prices$.get('apple');

      prices$.set('pear', 2);
      apple$.set(1);

      expect(prices$.get()).toEqual(
        new Map([
          ['pear', 2],
          ['apple', 1],
        ]),
      );
    });

    it('keeps the entry pods a reader holds when the Map arrives and leaves', () => {
      const prices$ = pod<Map<string, number> | null>(null);
      const apple$ = prices$.get('apple');
      const seen: Array<number | undefined> = [];
      satellite(() => {
        seen.push(apple$.get());
      });

      prices$.set(new Map([['apple', 1]]));
      prices$.set(null);

      expect(seen).toEqual([undefined, 1, undefined]);
    });

    it('is replaced whole with set(value) and set(value, undefined)', () => {
      const prices$ = pod<Map<string, number> | null>(null);

      prices$.set(new Map([['apple', 1]]));
      prices$.set(null, undefined);

      expect(prices$.get()).toBeNull();
    });

    it('leaves a pod of an object that may be null as it was: get() and set(value)', () => {
      const user$ = pod<{ name: string } | null>(null);

      user$.set({ name: 'Ada' });

      expect(user$.get()).toEqual({ name: 'Ada' });
      expect(user$.name.get()).toBe('Ada');
    });
  });

  describe('an instance of a subclass of Map or Set', () => {
    class Stock extends Map<string, number> {
      #audits = 0;

      audit(): number {
        this.#audits += 1;
        return this.#audits;
      }
    }

    it('is one value: read with get() and replaced with set(value)', () => {
      const stock = new Stock([['bolts', 3]]);
      const stock$ = pod(stock);

      expect(stock$.get()).toBe(stock);
      stock$.set(new Stock());
      expect(stock$.get().size).toBe(0);
    });

    it('says why the syntax of a Map does not work on it', () => {
      const stock$ = pod(new Stock([['bolts', 3]]));

      expect(() => stock$.get('bolts')).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(() => stock$.set('nuts', 4)).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(() => stock$.has('bolts')).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(() => stock$.delete('bolts')).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(() => stock$.size).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(stock$.get().audit()).toBe(1);
    });

    it('says so for a subclass of Set too', () => {
      class Tags extends Set<string> {}
      const tags$ = pod(new Tags(['red']));

      expect(() => tags$.add('blue')).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(() => tags$.clear()).toThrow(SUBCLASS_IS_ONE_VALUE);
    });
  });

  describe('a WeakMap and a WeakSet', () => {
    it('are one value each, as before', () => {
      const key = {};
      const cache = new WeakMap([[key, 1]]);
      const seen = new WeakSet([key]);
      const cache$ = pod(cache);
      const seen$ = pod(seen);

      expect(cache$.get()).toBe(cache);
      expect(seen$.get()).toBe(seen);
      expect(typeof memberOf(cache$, 'has')).not.toBe('function');
    });
  });

  describe('a field of a plain object named like a member of a Map or a Set', () => {
    it('is a child pod, switch or no switch', () => {
      const shirt$ = pod({
        size: 'L',
        has: true,
        values: [1, 2],
        delete: false,
        add: 0,
        clear: 'yes',
        keys: 'k',
        entries: 3,
        forEach: null,
      });

      shirt$.size.set('XL');
      shirt$.values.push(3);

      expect(shirt$.size.get()).toBe('XL');
      expect(shirt$.has.get()).toBe(true);
      expect(shirt$.values.length.get()).toBe(3);
      expect(shirt$.delete.get()).toBe(false);
      expect(shirt$.add.get()).toBe(0);
      expect(shirt$.clear.get()).toBe('yes');
      expect(shirt$.keys.get()).toBe('k');
      expect(shirt$.entries.get()).toBe(3);
      expect(shirt$.forEach.get()).toBeNull();
    });

    it('is a field of an object that may be null too', () => {
      const product$ = pod<{ size: number } | null>({ size: 2 });

      expect(product$.size.get()).toBe(2);
    });
  });

  describe('the pod of a Map of another realm', () => {
    it('is a pod of its entries, and its copies are of this realm', async () => {
      const { runInNewContext } = await import('node:vm');
      const foreign = runInNewContext('new Map([["a", 1]])') as Map<string, number>;
      const counts$ = pod(foreign);

      counts$.set('b', 2);

      expect(counts$.get('a').get()).toBe(1);
      expect(counts$.size).toBe(2);
      expect(counts$.get()).toBeInstanceOf(Map);
      expect(foreign.has('b')).toBe(false);
    });
  });

  describe('values that are no Map', () => {
    it('never reads the name of a class instance (a getter that may throw)', () => {
      let reads = 0;
      class Shelf {
        constructor(readonly aisle: string) {}
      }
      const shelf = Object.defineProperty(new Shelf('north'), Symbol.toStringTag, {
        get: () => {
          reads += 1;
          throw new Error('no name');
        },
      });
      const store$ = pod({ shelf });

      expect(store$.shelf.get()).toBe(shelf);
      expect(store$.shelf.aisle.get()).toBeUndefined();
      expect(reads).toBe(0);
    });

    it('takes a Set of another realm for a Set, and a subclass of another realm for one value', async () => {
      const { runInNewContext } = await import('node:vm');
      const foreign = runInNewContext(
        'class Stock extends Map {}; ({ tags: new Set(["red"]), stock: new Stock(), plain: { a: 1 } })',
      ) as { tags: Set<string>; stock: Map<string, number>; plain: { a: number } };
      const store$ = pod(foreign);

      store$.tags.add('blue');

      expect(store$.tags.size).toBe(2);
      expect(() => store$.stock.get('bolts')).toThrow(SUBCLASS_IS_ONE_VALUE);
      expect(store$.plain.a.get()).toBe(1);
    });
  });

  describe('a member function used apart from its pod', () => {
    it('finds its pod from the pod it is called on', () => {
      const first$ = pod(new Map([['a', 1]]));
      const second$ = pod(new Map([['b', 2]]));
      const has = first$.has;
      const keysOfSecond = second$.keys;

      expect(has.call(second$, 'b')).toBe(true);
      expect([...keysOfSecond.call(first$)]).toEqual(['a']);
    });
  });

  describe('a reducer pod and an async pod that hold a Map', () => {
    it('read their entries through the read-only pod they hand out', () => {
      type Action = { type: 'ADD'; key: string };
      const reduce = (state: Map<string, number>, action: Action): Map<string, number> =>
        new Map([...state, [action.key, state.size + 1]]);
      const counts$ = reducerPod(reduce, new Map([['a', 1]]));

      counts$.dispatch((type) => ({ type: type.ADD, key: 'b' }));

      expect(counts$.get('b').get()).toBe(2);
      expect(counts$.size).toBe(2);
      expect(memberOf(counts$, 'set')).toBeUndefined();
    });

    it('read the entries of an async pod', async () => {
      const prices$ = asyncPod(async () => new Map([['apple', 1]]));

      await prices$.fetch();

      expect(prices$.data.get('apple').get()).toBe(1);
    });
  });
});
