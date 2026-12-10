import { describe, it, expect, expectTypeOf, afterEach } from 'vitest';
import { pod, refPod, restorePods, type Pod, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

interface User {
  name: string;
}

describe('the types of the pod of a Map or a Set', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a Map', () => {
    it('has a pod per entry, the reads and the writes of a Map', () => {
      const users$ = pod(new Map<string, User>([['u1', { name: 'Ada' }]]));

      expectTypeOf(users$.get()).toEqualTypeOf<Map<string, User>>();
      expectTypeOf(users$.get('u1')).toEqualTypeOf<Pod<User>>();
      expectTypeOf(users$.get('u1').name).toEqualTypeOf<Pod<string>>();
      expectTypeOf(users$.size).toEqualTypeOf<number>();
      expectTypeOf(users$.has('u1')).toEqualTypeOf<boolean>();
      expectTypeOf(users$.delete).returns.toEqualTypeOf<boolean>();
      expectTypeOf(users$.set('u2', { name: 'Grace' })).toEqualTypeOf(users$);
      expectTypeOf([...users$.keys()]).toEqualTypeOf<string[]>();
      expectTypeOf([...users$.values()]).toEqualTypeOf<User[]>();
      expectTypeOf([...users$]).toEqualTypeOf<Array<[string, User]>>();
      expectTypeOf(users$.set).toBeCallableWith(new Map<string, User>());
      expectTypeOf(users$.set).toBeCallableWith((users: Map<string, User>) => users);

      expect(users$.get('u1').name.get()).toBe('Ada');
    });

    it('takes keys of the Map key type only', () => {
      const labels$ = pod(new Map<number, string>());

      expectTypeOf(labels$.get).toBeCallableWith(1);
      expectTypeOf(labels$.has).parameter(0).toEqualTypeOf<number>();
      expectTypeOf(labels$.set).toBeCallableWith(1, 'one');
    });

    it('is a Map pod also when its keys are objects, which a WeakMap has too', () => {
      const scores$ = pod(new Map<object, number>());

      expectTypeOf(scores$.size).toEqualTypeOf<number>();
      expectTypeOf(scores$.get({})).toEqualTypeOf<Pod<number>>();
    });

    it('reaches a Map inside an object, and a Map of Maps', () => {
      const store$ = pod({
        users: new Map<string, User>(),
        grid: new Map<string, Map<string, number>>(),
      });

      expectTypeOf(store$.users.get('u1').name).toEqualTypeOf<Pod<string>>();
      expectTypeOf(store$.grid.get('row').get('cell')).toEqualTypeOf<Pod<number>>();
    });

    it('has read-only entries and no writes on a read-only view', () => {
      const view$ = pod(new Map<string, User>()).readonly();

      expectTypeOf(view$.get('u1')).toEqualTypeOf<ReadonlyPod<User>>();
      expectTypeOf(view$.size).toEqualTypeOf<number>();
      expectTypeOf(view$).not.toHaveProperty('set');
      expectTypeOf(view$).not.toHaveProperty('delete');
      expectTypeOf(view$).not.toHaveProperty('clear');
    });
  });

  describe('a Map that may be null', () => {
    it('has its entries and set(key, value), and nothing else of a Map', () => {
      const prices$ = pod<Map<string, number> | null>(null);

      expectTypeOf(prices$.get('apple')).toEqualTypeOf<Pod<number | undefined>>();
      expectTypeOf(prices$.set('apple', 1)).toEqualTypeOf(prices$);
      expectTypeOf(prices$).not.toHaveProperty('size');
      expectTypeOf(prices$).not.toHaveProperty('has');
      expectTypeOf(prices$.readonly().get('apple')).toEqualTypeOf<
        ReadonlyPod<number | undefined>
      >();
    });

    it('leaves the fields of an object that may be null as they were', () => {
      const product$ = pod<{ size: number; values: string[] } | null>(null);

      expectTypeOf(product$.size).toEqualTypeOf<Pod<number | undefined>>();
      expectTypeOf(product$.values.length).toEqualTypeOf<ReadonlyPod<number | undefined>>();
    });
  });

  describe('a Set', () => {
    it('has the reads and the writes of a Set, and no pod per member', () => {
      const tags$ = pod(new Set<string>());

      expectTypeOf(tags$.get()).toEqualTypeOf<Set<string>>();
      expectTypeOf(tags$.add('red')).toEqualTypeOf(tags$);
      expectTypeOf(tags$.has('red')).toEqualTypeOf<boolean>();
      expectTypeOf(tags$.size).toEqualTypeOf<number>();
      expectTypeOf([...tags$]).toEqualTypeOf<string[]>();
      expectTypeOf(tags$.get).parameters.toEqualTypeOf<[]>();
      expectTypeOf(tags$.readonly()).not.toHaveProperty('add');
    });

    it('has nothing of a Set while it may be null', () => {
      const tags$ = pod<Set<string> | undefined>(undefined);

      expectTypeOf(tags$).not.toHaveProperty('add');
      expectTypeOf(tags$).not.toHaveProperty('size');
    });
  });

  describe('what stays as it was', () => {
    it('a field of a plain object named like a member of a Map', () => {
      const shirt$ = pod({ size: 'L', has: true, values: [1] });

      expectTypeOf(shirt$.size).toEqualTypeOf<Pod<string>>();
      expectTypeOf(shirt$.has).toEqualTypeOf<Pod<boolean>>();
      expectTypeOf(shirt$.values[0]).toEqualTypeOf<Pod<number>>();
    });

    it('a Map together with another kind of value is one value', () => {
      const status$ = pod<Map<string, number> | 'loading'>('loading');

      expectTypeOf(status$).not.toHaveProperty('size');
      expectTypeOf(status$.get()).toEqualTypeOf<Map<string, number> | 'loading'>();
    });

    it('a WeakMap and a WeakSet are one value each', () => {
      const cache$ = pod(new WeakMap<object, number>());
      const seen$ = pod(new WeakSet<object>());

      expectTypeOf(cache$.get).parameters.toEqualTypeOf<[]>();
      expectTypeOf(seen$).not.toHaveProperty('add');
    });

    it('a Map in a ref pod has untracked reads and the writes of a Map, and no get', () => {
      const latest$ = refPod(new Map<string, number>());

      expectTypeOf(latest$).not.toHaveProperty('get');
      expectTypeOf(latest$.size).toEqualTypeOf<number>();
      expectTypeOf(latest$.has('a')).toEqualTypeOf<boolean>();
      expectTypeOf(latest$.set('a', 1)).toEqualTypeOf(latest$);
      expectTypeOf(latest$.set).toBeCallableWith(new Map<string, number>());
      expectTypeOf(latest$.delete).returns.toEqualTypeOf<boolean>();
      expectTypeOf(latest$.peek()).toEqualTypeOf<Map<string, number>>();
      expectTypeOf(latest$.readonly()).not.toHaveProperty('set');
      expectTypeOf(latest$.readonly()).not.toHaveProperty('delete');
      expectTypeOf(latest$.readonly().size).toEqualTypeOf<number>();
    });

    it('a Set in a ref pod has untracked reads and the writes of a Set', () => {
      const seen$ = refPod(new Set<string>());

      expectTypeOf(seen$).not.toHaveProperty('get');
      expectTypeOf(seen$.add('a')).toEqualTypeOf(seen$);
      expectTypeOf([...seen$]).toEqualTypeOf<string[]>();
      expectTypeOf(seen$.readonly()).not.toHaveProperty('add');
    });

    it('a Map that may be null in a ref pod has set(key, value) only', () => {
      const later$ = refPod<Map<string, number> | null>(null);

      expectTypeOf(later$.set('a', 1)).toEqualTypeOf(later$);
      expectTypeOf(later$).not.toHaveProperty('size');
    });

    it('a pod of any is what it was, and generic code still hands a pod on', () => {
      function keep<T>(pod$: Pod<T>): Pod<T> {
        return pod$;
      }

      // (`JSON.parse` gives `any`, which takes the first overload of `pod()`, as it did
      // before: the type of a computed pod, with no member of a Map)
      expectTypeOf(pod(JSON.parse('{}'))).toEqualTypeOf<ReadonlyPod<any>>();
      expectTypeOf(pod(JSON.parse('{}'))).not.toHaveProperty('size');
      expectTypeOf(keep(pod(new Map<string, number>())).size).toEqualTypeOf<number>();
    });

    it('an entry pod is accepted by restorePods()', () => {
      const counts$ = pod(new Map([['a', 1]]));
      counts$.set('a', 2);

      restorePods({ only: [counts$.get('a'), counts$.readonly().get('a')] });

      expect(counts$.get('a').get()).toBe(1);
    });
  });
});
