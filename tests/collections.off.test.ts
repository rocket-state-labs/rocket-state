import { describe, it, expect, afterEach } from 'vitest';
import { origin, pod, restorePods, satellite, type Pod } from '../src';

/**
 * A Map and a Set before `enableMapsAndSets()` is called. This file never calls it:
 * Vitest gives every test file a module registry of its own, so the switch that other
 * files turn on is off here.
 */

/** Reaches a name the types offer only to a pod of a Map or a Set, as plain JavaScript can. */
function memberOf(pod$: object, name: string): unknown {
  return (pod$ as Record<string, unknown>)[name];
}

const SWITCH_IS_OFF = 'Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod';

describe('a Map or a Set in a pod before enableMapsAndSets()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('is one value, as a Date is', () => {
    it('reads the Map the pod was given', () => {
      const scores = new Map([['ada', 1]]);
      const scores$ = pod(scores);

      expect(scores$.get()).toBe(scores);
      expect(scores$.peek()).toBe(scores);
    });

    it('is replaced whole with set(), and wakes its readers', () => {
      const scores$ = pod(new Map([['ada', 1]]));
      const seen: number[] = [];
      satellite(() => {
        seen.push(scores$.get().size);
      });

      scores$.set(
        new Map([
          ['ada', 1],
          ['grace', 2],
        ]),
      );

      expect(seen).toEqual([1, 2]);
    });

    it('is replaced whole with set(value, origin)', () => {
      const tags$ = pod(new Set(['red']));

      tags$.set(new Set(['blue']), origin('Picker'));

      expect([...tags$.get()]).toEqual(['blue']);
    });

    it('has no size, has, add, delete or clear of a Map or a Set', () => {
      const tags$ = pod(new Set(['red']));

      for (const name of ['has', 'add', 'delete', 'clear', 'keys', 'values', 'forEach']) {
        expect(typeof memberOf(tags$, name), name).not.toBe('function');
      }
      expect((memberOf(tags$, 'size') as Pod<unknown>).get()).toBeUndefined();
    });
  });

  describe('get(key) is refused, with what to do', () => {
    it('throws for a Map: the whole Map handed out as an entry would be changed by its set()', () => {
      const scores = new Map([['ada', 1]]);
      const scores$ = pod(scores);

      expect(() => scores$.get('ada')).toThrow(SWITCH_IS_OFF);
      expect(scores.size).toBe(1);
    });

    it('throws for a Set and a subclass of Map', () => {
      class Stock extends Map<string, number> {}
      const tags$ = pod(new Set(['red']));
      const stock$ = pod(new Stock());
      const readWithItem = tags$.get as unknown as (item: string) => unknown;

      expect(() => readWithItem.call(tags$, 'red')).toThrow(SWITCH_IS_OFF);
      expect(() => stock$.get('bolts')).toThrow(SWITCH_IS_OFF);
    });

    it('leaves a pod of anything else as it was: an argument of get() is ignored', () => {
      const count$ = pod(3);
      const user$ = pod({ name: 'Ada' });
      const readWithAnything = count$.get as unknown as (extra: string) => number;
      const readUserWithAnything = user$.get as unknown as (extra: string) => unknown;

      expect(readWithAnything.call(count$, 'extra')).toBe(3);
      expect(readUserWithAnything.call(user$, 'extra')).toEqual({ name: 'Ada' });
    });
  });

  describe('set(key, value) is refused, with what to do', () => {
    it('throws for a Map, and keeps the Map', () => {
      const scores = new Map([['ada', 1]]);
      const scores$ = pod(scores);

      expect(() => scores$.set('grace' as never, 2 as never)).toThrow(SWITCH_IS_OFF);

      expect(scores$.get()).toBe(scores);
      expect(scores.has('grace')).toBe(false);
    });

    it('throws for a value that reads false (a counter set to 0)', () => {
      const counts$ = pod(new Map([['ada', 1]]));

      expect(() => counts$.set('ada' as never, 0 as never)).toThrow(SWITCH_IS_OFF);
      expect(() => counts$.set('ada' as never, null as never)).toThrow(SWITCH_IS_OFF);
      expect(() => counts$.set('ada' as never, '' as never)).toThrow(SWITCH_IS_OFF);
    });

    it('throws for a Set', () => {
      const tags$ = pod(new Set(['red']));

      expect(() => tags$.set('blue' as never, true as never)).toThrow(SWITCH_IS_OFF);
    });

    it('throws for a Map inside an object', () => {
      const store$ = pod({ users: new Map([['u1', 'Ada']]) });

      expect(() => store$.users.set('u2' as never, 'Grace' as never)).toThrow(SWITCH_IS_OFF);
      expect(store$.get().users.size).toBe(1);
    });

    it('throws for an instance of a subclass of Map', () => {
      class Stock extends Map<string, number> {}
      const stock$ = pod(new Stock([['bolts', 3]]));

      expect(() => stock$.set('nuts' as never, 4 as never)).toThrow(SWITCH_IS_OFF);
    });

    it('wakes nobody when it throws', () => {
      const scores$ = pod(new Map([['ada', 1]]));
      let runs = 0;
      satellite(() => {
        runs += 1;
        scores$.get();
      });

      expect(() => scores$.set('grace' as never, 2 as never)).toThrow();

      expect(runs).toBe(1);
    });

    it('lets set(value, undefined) through: generic code passes an origin it may not have', () => {
      const tags$ = pod(new Set(['red']));

      tags$.set(new Set(['blue']), undefined);

      expect([...tags$.get()]).toEqual(['blue']);
    });

    it('leaves a pod of anything else as it was: a second argument that is no origin is ignored', () => {
      const count$ = pod(0);
      const setWithAnything = count$.set.bind(count$) as (value: number, extra: unknown) => void;

      setWithAnything(1, 'not an origin');

      expect(count$.get()).toBe(1);
    });
  });

  describe('a field of a plain object named like a member of a Map or a Set', () => {
    it('is a child pod', () => {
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

      expect(shirt$.size.get()).toBe('L');
      expect(shirt$.has.get()).toBe(true);
      expect(shirt$.values[1].get()).toBe(2);
      expect(shirt$.delete.get()).toBe(false);
      expect(shirt$.add.get()).toBe(0);
      expect(shirt$.clear.get()).toBe('yes');
      expect(shirt$.keys.get()).toBe('k');
      expect(shirt$.entries.get()).toBe(3);
      expect(shirt$.forEach.get()).toBeNull();
    });

    it('is written as a child pod', () => {
      const shirt$ = pod({ size: 'L' });

      shirt$.size.set('XL');

      expect(shirt$.get()).toEqual({ size: 'XL' });
    });
  });
});
