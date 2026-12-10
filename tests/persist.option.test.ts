import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import {
  pod,
  persist,
  restorePods,
  type PersistedPod,
  type PersistOption,
  type PersistSettings,
  type Pod,
  type PodOptions,
  type StorageAdapter,
} from '../src';
import { usePod } from '../src/react';

/** In-memory synchronous storage (behaves like `localStorage`) that counts its calls. */
function createSyncStorage(initialEntries: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initialEntries));
  const storage = {
    getItem: vi.fn((key: string): string | null => entries.get(key) ?? null),
    setItem: vi.fn((key: string, value: string): void => {
      entries.set(key, value);
    }),
  };
  return { storage, entries };
}

const MESSAGE = "Rocket State: persist takes persist('key')";

describe('the persist option takes what persist() returns', () => {
  afterEach(() => {
    restorePods();
    vi.unstubAllGlobals();
  });

  describe('persist(key)', () => {
    it('keeps the pod in localStorage under that key', () => {
      const { storage, entries } = createSyncStorage({ theme: '"dark"' });
      vi.stubGlobal('localStorage', storage);

      const theme$ = pod('light', { persist: persist('theme') });
      expect(theme$.get()).toBe('dark');
      expect(theme$.isHydrated.get()).toBe(true);

      theme$.set('sepia');
      expect(entries.get('theme')).toBe('"sepia"');
    });

    it('reads localStorage when the pod is created, not when persist() is called', () => {
      const kept = persist('theme');
      const { storage } = createSyncStorage({ theme: '"dark"' });
      vi.stubGlobal('localStorage', storage);

      expect(storage.getItem).not.toHaveBeenCalled();
      expect(pod('light', { persist: kept }).get()).toBe('dark');
    });
  });

  describe('persist({ key, storage })', () => {
    it('keeps the pod in the storage given', () => {
      const { storage, entries } = createSyncStorage({ cart: '{"items":["fuel"]}' });

      const cart$ = pod({ items: [] as string[] }, { persist: persist({ key: 'cart', storage }) });
      expect(cart$.items.get()).toEqual(['fuel']);

      cart$.items.push('oxygen');
      expect(entries.get('cart')).toBe('{"items":["fuel","oxygen"]}');
    });

    it('uses localStorage when no storage is given', () => {
      const { storage } = createSyncStorage({ cart: '{"items":["fuel"]}' });
      vi.stubGlobal('localStorage', storage);

      const cart$ = pod({ items: [] as string[] }, { persist: persist({ key: 'cart' }) });
      expect(cart$.items.get()).toEqual(['fuel']);
    });
  });

  describe('one persist() value given to two pods', () => {
    it('keeps both under the same key, as two pods given the same key are', () => {
      const { storage, entries } = createSyncStorage({ volume: '3' });
      const kept = persist({ key: 'volume', storage });

      const first$ = pod(0, { persist: kept });
      const second$ = pod(0, { persist: kept });
      expect([first$.get(), second$.get()]).toEqual([3, 3]);
      expect(storage.getItem).toHaveBeenCalledTimes(2);

      first$.set(5);
      expect(entries.get('volume')).toBe('5');
      // Each pod is its own: the second neither hears the first nor loses its value
      expect(second$.get()).toBe(3);
      second$.set(7);
      expect(entries.get('volume')).toBe('7');
    });

    it('gives each pod its own isHydrated', () => {
      const { storage } = createSyncStorage();
      const kept = persist({ key: 'volume', storage });

      const first$ = pod(0, { persist: kept });
      const second$ = pod(0, { persist: kept });
      expect(first$.isHydrated).not.toBe(second$.isHydrated);
      expect([first$.isHydrated.get(), second$.isHydrated.get()]).toEqual([true, true]);
    });
  });

  describe('a key or an object as such', () => {
    it('throws for a key, before localStorage is read or written', () => {
      const { storage } = createSyncStorage({ cart: '{"items":["fuel"]}' });
      vi.stubGlobal('localStorage', storage);

      expect(() => pod({ items: [] }, { persist: 'cart' as unknown as PersistOption })).toThrow(
        new TypeError(MESSAGE),
      );
      expect(storage.getItem).not.toHaveBeenCalled();
      expect(storage.setItem).not.toHaveBeenCalled();
    });

    it('throws for an object with a key and a storage, before the storage is read or written', () => {
      const { storage } = createSyncStorage({ cart: '{"items":["fuel"]}' });
      const option = { key: 'cart', storage } as unknown as PersistOption;

      expect(() => pod({ items: [] }, { persist: option })).toThrow(new TypeError(MESSAGE));
      expect(storage.getItem).not.toHaveBeenCalled();
      expect(storage.setItem).not.toHaveBeenCalled();
    });

    it('leaves out nothing to restore: a bare restorePods() afterwards resets nothing', () => {
      const { storage } = createSyncStorage();
      const option = { key: 'cart', storage } as unknown as PersistOption;
      expect(() => pod(0, { persist: option })).toThrow(TypeError);

      expect(() => restorePods()).not.toThrow();
      expect(storage.getItem).not.toHaveBeenCalled();
    });

    it('lets persist: undefined stand for no persistence, as before', () => {
      const count$ = pod(0, { persist: undefined });
      expect(count$.get()).toBe(0);
      // Not a persisted pod: `isHydrated` is not its own
      expect((count$ as unknown as { isHydrated?: unknown }).isHydrated).toBeUndefined();
    });

    it('makes no persisted pod for persist: null, and reads no storage (until 2026-11-30 it made one without storage)', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"dark"}' });
      vi.stubGlobal('localStorage', storage);

      // (A JavaScript caller, or options built from optional values)
      const settings$ = pod(
        { theme: 'light', isHydrated: 'field' },
        {
          persist: null as unknown as PersistOption,
        },
      );
      expect(settings$.theme.get()).toBe('light');
      // Not a persisted pod: `isHydrated` is the field's child pod
      expect(settings$.isHydrated.get()).toBe('field');
      expect(storage.getItem).not.toHaveBeenCalled();
    });
  });

  describe('the other values the types exclude', () => {
    it('throws for an empty key, 0 and false as for any value persist() did not make', () => {
      const { storage } = createSyncStorage();
      vi.stubGlobal('localStorage', storage);

      for (const value of ['', 0, false]) {
        expect(() => pod(1, { persist: value as unknown as PersistOption })).toThrow(
          new TypeError(MESSAGE),
        );
      }
      expect(storage.getItem).not.toHaveBeenCalled();
    });

    it('lets a computed pod ignore persist, whatever it is given', () => {
      const { storage } = createSyncStorage({ total: '9' });
      vi.stubGlobal('localStorage', storage);
      const options = [persist('total'), 'total', { key: 'total' }, 0, null];

      for (const value of options) {
        const total$ = pod(() => 1, { persist: value as unknown as PersistOption });
        expect(total$.get()).toBe(1);
      }
      expect(storage.getItem).not.toHaveBeenCalled();
    });

    it("is told by a method's name that no string, number, list or function has", () => {
      // (`pod()` asks the option for that method: one every string had, such as `at`,
      // would let `persist: 'cart'` through without a word. The build pins its short name.)
      const [methodName] = Object.keys(persist('cart')) as [string];
      for (const builtIn of [String, Number, Boolean, Array, Function, Object]) {
        expect(methodName in builtIn.prototype).toBe(false);
      }
    });
  });

  describe('two copies of the engine', () => {
    it('refuses a pod of one copy given persist() of another, before storage is read', async () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"dark"}' });
      // A second copy of the library, as an app that loads it twice has (one `import`ed,
      // one `require`d): a fresh module registry evaluates every module again
      vi.resetModules();
      const otherCopy = await import('../src');

      expect(() =>
        otherCopy.pod({ theme: 'light' }, { persist: persist({ key: 'settings', storage }) }),
      ).toThrow(
        new TypeError('Rocket State: persist() and pod() come from two copies of rocket-state'),
      );
      expect(storage.getItem).not.toHaveBeenCalled();
      // Each copy with its own persist() works
      expect(
        otherCopy
          .pod({ theme: 'light' }, { persist: otherCopy.persist({ key: 'settings', storage }) })
          .theme.get(),
      ).toBe('dark');
    });
  });

  describe('the isHydrated pod persist() sets up', () => {
    it('is one pod, handed out the same at every read', () => {
      const { storage } = createSyncStorage();
      const settings$ = pod({ theme: 'light' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.isHydrated).toBe(settings$.isHydrated);
    });

    it("is a leaf pod's too: the handle of a number is its node", () => {
      const { storage } = createSyncStorage({ count: '4' });
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      expect(count$.isHydrated).toBe(count$.isHydrated);
      expect(count$.isHydrated.get()).toBe(true);
      expect(count$.get()).toBe(4);
    });

    it('is left be by restorePods({ only }) and by a bare restorePods()', () => {
      const { storage } = createSyncStorage({ count: '4' });
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      restorePods({ only: [count$.isHydrated] });
      expect(count$.isHydrated.get()).toBe(true);
      expect(count$.get()).toBe(4);
      restorePods();
      expect(count$.isHydrated.get()).toBe(true);
    });
  });

  describe('the types', () => {
    it('take a key or a key and a storage, and give a PersistOption', () => {
      expectTypeOf(persist).toBeCallableWith('cart');
      expectTypeOf(persist).toBeCallableWith({ key: 'cart' });
      expectTypeOf(persist).toBeCallableWith({ key: 'cart', storage: undefined });
      expectTypeOf(persist).toBeCallableWith({ key: 'cart', storage: {} as StorageAdapter });
      expectTypeOf(persist).parameter(0).toEqualTypeOf<string | PersistSettings>();
      expectTypeOf(persist('cart')).toEqualTypeOf<PersistOption>();
    });

    it('make the pod a persisted pod', () => {
      expectTypeOf(pod(0, { persist: persist('count') })).toEqualTypeOf<PersistedPod<number>>();
      expectTypeOf(pod({ a: 1 }, { persist: persist({ key: 'a' }) })).toEqualTypeOf<
        PersistedPod<{ a: number }>
      >();
    });

    it('refuse a key or an object as such for the option', () => {
      expectTypeOf<string>().not.toMatchTypeOf<PersistOption>();
      expectTypeOf<{ key: string }>().not.toMatchTypeOf<PersistOption>();
      expectTypeOf<{ key: string; storage: StorageAdapter }>().not.toMatchTypeOf<PersistOption>();
      expectTypeOf<{ persist: string }>().not.toMatchTypeOf<PodOptions<number>>();
      expectTypeOf<{ persist: { key: string } }>().not.toMatchTypeOf<PodOptions<number>>();
    });

    it('refuse them for pod() and usePod() alike', () => {
      type ValueOverload = (initialValue: number, options: { persist: string }) => Pod<number>;
      expectTypeOf(pod).not.toMatchTypeOf<ValueOverload>();
      expectTypeOf(usePod).not.toMatchTypeOf<ValueOverload>();
    });
  });
});
