import { describe, it, expect, vi, afterEach } from 'vitest';
import { types } from 'node:util';
import { pod, satellite, restorePods, type Pod } from '../src';
import { findPodNode, getPodNode, POD_NODE } from '../src/handle';

describe('pod handles', () => {
  afterEach(() => {
    restorePods();
  });

  describe('handle shape', () => {
    it('is a Proxy for a pod holding a plain object', () => {
      const state$ = pod({ count: 0 });

      expect(types.isProxy(state$)).toBe(true);
    });

    it('is a Proxy for a pod holding an array', () => {
      const tags$ = pod(['a']);

      expect(types.isProxy(tags$)).toBe(true);
    });

    it('is a Proxy for a pod holding null or undefined, which may later hold an object', () => {
      const empty$ = pod<{ name: string } | null>(null);
      const missing$ = pod<{ name: string } | undefined>(undefined);

      expect(types.isProxy(empty$)).toBe(true);
      expect(types.isProxy(missing$)).toBe(true);
    });

    it('is the plain node, with no Proxy in between, for primitive values', () => {
      expect(types.isProxy(pod(0))).toBe(false);
      expect(types.isProxy(pod('text'))).toBe(false);
      expect(types.isProxy(pod(true))).toBe(false);
      expect(types.isProxy(pod(BigInt(1)))).toBe(false);
      expect(types.isProxy(pod(Symbol('token')))).toBe(false);
    });

    it('is a Proxy for Date, Map and Set values, which stay atomic', () => {
      expect(types.isProxy(pod(new Date(0)))).toBe(true);
      expect(types.isProxy(pod(new Map<string, number>()))).toBe(true);
      expect(types.isProxy(pod(new Set<string>()))).toBe(true);
    });

    it('returns the stored Date, Map or Set itself from .get()', () => {
      const launchDate = new Date(0);
      const scores = new Map([['ada', 1]]);

      expect(pod(launchDate).get()).toBe(launchDate);
      expect(pod(scores).get()).toBe(scores);
    });

    it('is the plain node for a child holding a primitive', () => {
      const state$ = pod({ user: { name: 'Grace' } });

      expect(types.isProxy(state$.user)).toBe(true);
      expect(types.isProxy(state$.user.name)).toBe(false);
    });

    it('is a Proxy for a child holding a class instance, which stays atomic', () => {
      class Coordinates {
        constructor(readonly latitude: number) {}
      }
      const location$ = pod({ origin: new Coordinates(51) });
      // Runtime guard: the types already forbid key access on a class-instance pod
      const originProperties = location$.origin as unknown as Record<string, Pod<unknown>>;

      expect(types.isProxy(location$.origin)).toBe(true);
      expect(location$.origin.get().latitude).toBe(51);
      expect(originProperties.latitude.get()).toBeUndefined();
    });

    it('is always a Proxy for a read-only view, even of a primitive', () => {
      const count$ = pod(0);

      expect(types.isProxy(count$.readonly())).toBe(true);
    });
  });

  describe('child pods', () => {
    it('creates child pods lazily, on first access', () => {
      const state$ = pod({ user: { name: 'Grace' }, theme: 'dark' });
      const rootNode = getPodNode(state$);

      expect(rootNode.namedChildren).toBeUndefined();
      state$.user.name.get();

      expect(Array.from(rootNode.namedChildren?.keys() ?? [])).toEqual(['user']);
    });

    it('returns the same child pod on every access', () => {
      const state$ = pod({ user: { name: 'Grace' } });

      expect(state$.user).toBe(state$.user);
      expect(state$.user.name).toBe(state$.user.name);
    });

    it('returns the same index pod on every access', () => {
      const tags$ = pod(['a']);

      expect(tags$[0]).toBe(tags$[0]);
      expect(tags$.length).toBe(tags$.length);
    });

    it('keeps the same child pod after its value is replaced', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const user$ = state$.user;

      state$.set({ user: { name: 'Ada' } });

      expect(state$.user).toBe(user$);
    });

    it('treats a plain object with its own constructor key as a plain object', () => {
      const recipe$ = pod({ constructor: 'Ada', servings: 2 });

      recipe$.servings.set(4);

      expect(recipe$.constructor.get()).toBe('Ada');
      expect(recipe$.get()).toEqual({ constructor: 'Ada', servings: 4 });
    });

    it('treats an instance of an Array subclass as a list', () => {
      class TagList extends Array<string> {}
      const tags = TagList.from(['a', 'b']) as TagList;
      const tags$ = pod(tags);

      tags$[1].set('z');

      expect(tags$[0].get()).toBe('a');
      expect(tags$.get()).toEqual(['a', 'z']);
    });

    it('treats a class instance as atomic, with child pods holding undefined', () => {
      class Coordinates {
        constructor(readonly latitude: number) {}
      }
      const origin$ = pod(new Coordinates(51));
      // Runtime guard: the types already forbid key access on a class-instance pod
      const originProperties = origin$ as unknown as Record<string, Pod<unknown>>;

      expect(originProperties.latitude.get()).toBeUndefined();
      expect(origin$.get().latitude).toBe(51);
    });

    it('gives child pods of null and primitive values the value undefined', () => {
      const state$ = pod<{ profile: { name: string } | null; count: number }>({
        profile: null,
        count: 1,
      });

      expect(state$.profile.name.get()).toBeUndefined();
      expect(state$.count.get()).toBe(1);
    });

    it('treats an object without a prototype as a plain object', () => {
      const dictionary: Record<string, number> = Object.assign(Object.create(null), { alpha: 1 });
      const dictionary$ = pod(dictionary);

      dictionary$.alpha.set(2);

      expect(dictionary$.alpha.get()).toBe(2);
      expect(dictionary$.get()).toEqual({ alpha: 2 });
    });
  });

  describe('leaf handle upgrade', () => {
    it('exposes child pods once a child that held a primitive receives an object', () => {
      const state$ = pod<{ slot: number | { label: string } }>({ slot: 1 });
      const leafHandle = state$.slot;

      state$.slot.set({ label: 'upgraded' });
      // The union type exposes no common keys, so view the upgraded slot as the object it now holds
      const upgradedSlot$ = state$.slot as unknown as Pod<{ label: string }>;

      // Compared with === because a failed toBe() deep-compares, and pods expose endless child keys
      expect(upgradedSlot$ === (leafHandle as unknown)).toBe(false);
      expect(types.isProxy(upgradedSlot$)).toBe(true);
      expect(upgradedSlot$.label.get()).toBe('upgraded');
    });

    it('keeps notifying readers of the node after the upgrade', () => {
      const state$ = pod<{ slot: number | { label: string } }>({ slot: 1 });
      const reader = vi.fn();

      satellite(() => {
        reader(state$.slot.get());
      });
      state$.slot.set({ label: 'upgraded' });

      expect(reader).toHaveBeenCalledTimes(2);
      expect(reader).toHaveBeenLastCalledWith({ label: 'upgraded' });
    });

    it('upgrades a primitive handle to a Proxy when the node receives a Date', () => {
      const state$ = pod<{ slot: number | Date }>({ slot: 1 });
      const leafHandle: unknown = state$.slot;

      state$.slot.set(new Date(0));

      expect(state$.slot === leafHandle).toBe(false);
      expect(types.isProxy(state$.slot)).toBe(true);
      expect(getPodNode(state$.slot)).toBe(leafHandle);
    });

    it('upgrades a primitive handle to a Proxy when the node receives null', () => {
      const state$ = pod<{ slot: number | null }>({ slot: 1 });
      const leafHandle: unknown = state$.slot;

      state$.slot.set(null);

      expect(state$.slot === leafHandle).toBe(false);
      expect(types.isProxy(state$.slot)).toBe(true);
      expect(state$.slot.get()).toBeNull();
    });

    it('upgrades a primitive handle to a Proxy when the node receives undefined', () => {
      const state$ = pod<{ slot?: number }>({ slot: 1 });
      const leafHandle: unknown = state$.slot;

      state$.slot.set(undefined);

      expect(state$.slot === leafHandle).toBe(false);
      expect(types.isProxy(state$.slot)).toBe(true);
    });

    it('keeps the old leaf handle working after the upgrade, since it is the node itself', () => {
      const state$ = pod<{ slot: number | null }>({ slot: 1 });
      const leafHandle = state$.slot;

      state$.slot.set(null);
      leafHandle.set(3);

      expect(state$.slot.get()).toBe(3);
      expect(state$.get()).toEqual({ slot: 3 });
    });

    it('keeps the Proxy once the node goes back to a primitive', () => {
      const state$ = pod<{ slot: number | null }>({ slot: 1 });
      state$.slot.set(null);
      const proxyHandle: unknown = state$.slot;

      state$.slot.set(2);

      expect(state$.slot === proxyHandle).toBe(true);
      expect(state$.slot.get()).toBe(2);
    });

    it('keeps the same leaf handle while the child receives other primitives', () => {
      const state$ = pod({ count: 1 });
      const leafHandle = state$.count;

      state$.count.set(2);

      expect(state$.count).toBe(leafHandle);
    });
  });

  describe('pod methods', () => {
    it('returns the same method on every access', () => {
      const state$ = pod({ count: 0 });

      expect(state$.get).toBe(state$.get);
      expect(state$.set).toBe(state$.set);
    });

    it('shares one function per method name between every pod', () => {
      const first$ = pod({ user: { name: 'Ada' } });
      const second$ = pod({ label: 'two' });

      // Viewed as unknown: the two pods' method types differ, but the functions are one and the same
      const firstGet: unknown = first$.get;
      const childSet: unknown = first$.user.set;

      expect(firstGet === second$.get).toBe(true);
      expect(childSet === second$.set).toBe(true);
      expect(first$.readonly().get === first$.get).toBe(true);
    });

    it('reads the value of the pod it is called on', () => {
      const state$ = pod({ count: 3 });

      expect(state$.get()).toEqual({ count: 3 });
    });

    it('writes one pod with the value read from another in the same expression', () => {
      const target$ = pod({ count: 0 });
      const source$ = pod({ count: 7 });

      target$.set(source$.get());

      expect(target$.get()).toEqual({ count: 7 });
      expect(source$.get()).toEqual({ count: 7 });
    });

    it('writes a child pod with the value read from a child of another pod', () => {
      const target$ = pod({ user: { name: 'Ada' } });
      const source$ = pod({ user: { name: 'Grace' } });

      target$.user.set(source$.user.get());

      expect(target$.user.name.get()).toBe('Grace');
      expect(source$.user.name.get()).toBe('Grace');
    });

    it('reads the value of whichever pod a fetched method is called on', () => {
      const first$ = pod({ count: 1 });
      const second$ = pod({ count: 2 });
      const read = first$.get;

      expect(read.call(first$)).toEqual({ count: 1 });
      expect(read.call(second$)).toEqual({ count: 2 });
      expect(read.call(first$)).toEqual({ count: 1 });
    });

    it('serves a read-only view and the writable pod of the same node alike', () => {
      const state$ = pod({ count: 1 });
      const view$ = state$.readonly();

      state$.set({ count: 2 });

      expect(view$.get()).toEqual({ count: 2 });
      expect(view$.count.peek()).toBe(2);
      expect(state$.get()).toEqual({ count: 2 });
    });

    it('calls get() on an object whose prototype is a read-only view', () => {
      const state$ = pod({ count: 5 });
      const reducerLike = Object.create(state$.readonly(), {
        dispatch: { value: () => 'dispatched' },
      }) as { get(): { count: number }; dispatch(): string };

      expect(reducerLike.get()).toEqual({ count: 5 });
      expect(reducerLike.dispatch()).toBe('dispatched');
    });

    it('calls a method kept from one pod on that pod, after another pod was read in between', () => {
      const first$ = pod({ count: 1 });
      const second$ = pod({ count: 2 });
      const readFirst = first$.get;

      expect(second$.get()).toEqual({ count: 2 });

      expect(readFirst.call(first$)).toEqual({ count: 1 });
    });

    it('calls a method asked of one pod on the pod it is called on, not the one it was asked of', () => {
      const first$ = pod({ count: 1 });
      const second$ = pod({ count: 2 });

      // Asked of `first$` and called right away, but on `second$`
      first$.set.call(second$, { count: 20 });

      expect(first$.get()).toEqual({ count: 1 });
      expect(second$.get()).toEqual({ count: 20 });
    });

    it('calls a method asked of a writable pod on the read-only view of the same node', () => {
      const state$ = pod({ count: 1 });
      const view$ = state$.readonly();

      expect(state$.get.call(view$)).toEqual({ count: 1 });
      expect(view$.peek.call(state$)).toEqual({ count: 1 });
    });

    it('hands both arguments of a method on to the node', () => {
      const state$ = pod({ user: { name: 'Ada' } });
      const seenValues: Array<[unknown, unknown]> = [];

      const [stopListening] = state$.user.onChange(
        (value, previousValue) => seenValues.push([value, previousValue]),
        { identify: 'UserListener' },
      );
      state$.user.set({ name: 'Grace' });
      stopListening();

      expect(seenValues).toEqual([[{ name: 'Grace' }, { name: 'Ada' }]]);
    });

    it('pushes any number of items through a list pod', () => {
      const numbers$ = pod([1]);

      const length = numbers$.push(2, 3, 4, 5);

      expect(length).toBe(5);
      expect(numbers$.get()).toEqual([1, 2, 3, 4, 5]);
    });

    it('throws a TypeError when a method is called detached from its pod', () => {
      const state$ = pod({ count: 0 });
      const { get } = state$;

      expect(() => get()).toThrow(TypeError);
    });

    it('throws a TypeError when a method is called on something that is not a pod', () => {
      const state$ = pod({ count: 0 });
      const read = state$.get;

      expect(() => read.call({})).toThrow(TypeError);
    });
  });

  describe('reserved and special property names', () => {
    it('treats push as an ordinary child key on a plain object', () => {
      const state$ = pod({ push: 1 });

      expect(state$.push.get()).toBe(1);
    });

    it('treats remove as an ordinary child key on a plain object', () => {
      const state$ = pod({ remove: 'keep me' });

      state$.remove.set('still a child');

      expect(state$.get()).toEqual({ remove: 'still a child' });
    });

    it('treats the names of built-in object members as ordinary child keys', () => {
      const state$ = pod({ toString: 'text', hasOwnProperty: 2, valueOf: null as number | null });

      state$.valueOf.set(3);

      expect(state$.toString.get()).toBe('text');
      expect(state$.hasOwnProperty.get()).toBe(2);
      expect(state$.get()).toEqual({ toString: 'text', hasOwnProperty: 2, valueOf: 3 });
    });

    it('treats isHydrated as an ordinary child key on a pod without persist', () => {
      const state$ = pod({ isHydrated: 'yes' });

      expect(state$.isHydrated.get()).toBe('yes');
    });

    it('returns undefined for symbol keys', () => {
      const state$ = pod({ count: 0 });
      // Runtime guard: symbol keys are not part of the Pod type
      const symbolProperties = state$ as unknown as Record<symbol, unknown>;

      expect(symbolProperties[Symbol.iterator]).toBeUndefined();
      expect(symbolProperties[Symbol('custom')]).toBeUndefined();
    });

    it('answers the internal node symbol with the underlying node, on every handle shape', () => {
      const state$ = pod({ count: 0 });
      const count$ = pod(0);
      const rootNode = getPodNode(state$);

      expect((state$ as unknown as Record<symbol, unknown>)[POD_NODE]).toBe(rootNode);
      expect((state$.readonly() as unknown as Record<symbol, unknown>)[POD_NODE]).toBe(rootNode);
      expect(getPodNode(count$)).toBe(count$);
    });

    it('finds the node behind a pod, and nothing behind a pod look-alike', () => {
      const state$ = pod({ count: 0 });
      const lookAlike = { get: () => 1 };

      expect(findPodNode(state$)).toBe(getPodNode(state$));
      expect(findPodNode(state$.count)).toBe(getPodNode(state$.count));
      expect(findPodNode(lookAlike)).toBeUndefined();
    });
  });

  describe('assignment', () => {
    it('throws a Rocket State error when assigning to a property of a pod', () => {
      const state$ = pod({ count: 0 });

      expect(() => {
        (state$ as { count: unknown }).count = 5;
      }).toThrow('Rocket State: use .set() to change a pod');
    });

    it('says a read-only view is read-only when a property of it is assigned', () => {
      const view$ = pod({ count: 0 }).readonly();

      expect(() => {
        (view$ as { count: unknown }).count = 5;
      }).toThrow('Rocket State: this pod is read-only');
    });

    it('leaves the value unchanged after a rejected assignment', () => {
      const state$ = pod({ count: 0 });

      expect(() => {
        (state$ as { count: unknown }).count = 5;
      }).toThrow();

      expect(state$.count.get()).toBe(0);
    });
  });
});
