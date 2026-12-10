import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, persist, launchPods, liftoff, restorePods, type StorageAdapter } from '../src';
import { serializeValue, deserializeValue } from '../src/persist';

/** In-memory synchronous storage (behaves like `localStorage`). */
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

/** Async storage whose single read stays pending until the test resolves or rejects it. */
function createDeferredStorage() {
  let resolveRead: (storedValue: string | null) => void = () => {};
  let rejectRead: (reason: Error) => void = () => {};
  const storage = {
    getItem: vi.fn(
      () =>
        new Promise<string | null>((resolve, reject) => {
          resolveRead = resolve;
          rejectRead = reject;
        }),
    ),
    setItem: vi.fn(async (_key: string, _value: string): Promise<void> => {}),
  };
  return {
    storage,
    resolveRead: (storedValue: string | null) => resolveRead(storedValue),
    rejectRead: (reason: Error) => rejectRead(reason),
  };
}

/** Lets pending promise callbacks (and any unhandled-rejection reports) run. */
function waitForPendingCallbacks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('pod() with persist', () => {
  afterEach(() => {
    restorePods();
    vi.unstubAllGlobals();
  });

  describe('synchronous storage', () => {
    it('loads the stored value before pod() returns', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"light","fontSize":18}' });

      const settings$ = pod(
        { theme: 'dark', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );

      expect(settings$.get()).toEqual({ theme: 'light', fontSize: 18 });
      expect(settings$.theme.get()).toBe('light');
    });

    it('reports isHydrated as true immediately', () => {
      const { storage } = createSyncStorage();

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.isHydrated.get()).toBe(true);
    });

    it('does not write the freshly loaded value back to storage', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"light"}' });

      pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(storage.setItem).not.toHaveBeenCalled();
    });

    it('writes the serialized value to storage when the root pod is set', () => {
      const { storage, entries } = createSyncStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      settings$.set({ theme: 'light' });

      expect(storage.setItem).toHaveBeenCalledTimes(1);
      expect(entries.get('settings')).toBe('{"theme":"light"}');
    });

    it('writes the whole new root value when a nested child pod is set', () => {
      const { storage, entries } = createSyncStorage();
      const settings$ = pod(
        { theme: 'dark', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );

      settings$.theme.set('light');

      expect(storage.setItem).toHaveBeenCalledTimes(1);
      expect(entries.get('settings')).toBe('{"theme":"light","fontSize":14}');
    });

    it('persists a pod holding a primitive value', () => {
      const { storage, entries } = createSyncStorage({ count: '5' });

      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });
      expect(count$.get()).toBe(5);
      expect(count$.isHydrated.get()).toBe(true);

      count$.set(6);
      expect(entries.get('count')).toBe('6');
    });
  });

  describe('default storage', () => {
    it('uses globalThis.localStorage when persist is a string key', () => {
      const { storage, entries } = createSyncStorage({ theme: '"light"' });
      vi.stubGlobal('localStorage', storage);

      const theme$ = pod('dark', { persist: persist('theme') });
      expect(theme$.get()).toBe('light');

      theme$.set('system');
      expect(entries.get('theme')).toBe('"system"');
    });

    it('uses globalThis.localStorage when persist is an object without storage', () => {
      const { storage } = createSyncStorage({ theme: '"light"' });
      vi.stubGlobal('localStorage', storage);

      const theme$ = pod('dark', { persist: persist({ key: 'theme' }) });

      expect(theme$.get()).toBe('light');
    });

    it('keeps the pod working, unpersisted and hydrated, without localStorage', () => {
      vi.stubGlobal('localStorage', undefined);

      const theme$ = pod('dark', { persist: persist('theme') });
      theme$.set('light');

      expect(theme$.get()).toBe('light');
      expect(theme$.isHydrated.get()).toBe(true);
    });

    it('keeps the pod working, unpersisted and hydrated, when reading localStorage throws', () => {
      // Registers the global for vi.unstubAllGlobals(), then swaps in a throwing getter
      vi.stubGlobal('localStorage', undefined);
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get: () => {
          throw new Error('SecurityError: access denied in sandboxed iframe');
        },
      });

      const theme$ = pod('dark', { persist: persist('theme') });
      theme$.set('light');

      expect(theme$.get()).toBe('light');
      expect(theme$.isHydrated.get()).toBe(true);
    });
  });

  describe('asynchronous storage', () => {
    it('reports isHydrated as false until the stored value has been read', async () => {
      const { storage, resolveRead } = createDeferredStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.isHydrated.get()).toBe(false);

      resolveRead('{"theme":"light"}');
      await waitForPendingCallbacks();

      expect(settings$.isHydrated.get()).toBe(true);
    });

    it('hydrates the pod with the value the read resolves to', async () => {
      const { storage, resolveRead } = createDeferredStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.theme.get()).toBe('dark');

      resolveRead('{"theme":"light"}');
      await liftoff(settings$.isHydrated);

      expect(settings$.theme.get()).toBe('light');
    });

    it('works with storage whose getItem is an async function', async () => {
      const storage: StorageAdapter = {
        getItem: async () => '{"theme":"light"}',
        setItem: async () => {},
      };
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      await liftoff(settings$.isHydrated);

      expect(settings$.theme.get()).toBe('light');
    });

    it('treats a rejected read as nothing stored and still reports isHydrated', async () => {
      const { storage, rejectRead } = createDeferredStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      rejectRead(new Error('storage unavailable'));
      await liftoff(settings$.isHydrated);

      expect(settings$.theme.get()).toBe('dark');
    });

    it('writes only the changes made after hydration, never the loaded value', async () => {
      const { storage, resolveRead } = createDeferredStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      resolveRead('{"theme":"light"}');
      await liftoff(settings$.isHydrated);
      expect(storage.setItem).not.toHaveBeenCalled();

      settings$.theme.set('system');
      expect(storage.setItem).toHaveBeenCalledWith('settings', '{"theme":"system"}');
    });
  });

  describe('missing or unreadable stored data', () => {
    it('keeps the initial value when getItem returns null', () => {
      const { storage } = createSyncStorage();

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.get()).toEqual({ theme: 'dark' });
    });

    it('keeps the initial value when getItem returns undefined', () => {
      const storage: StorageAdapter = { getItem: () => undefined, setItem: vi.fn() };

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.get()).toEqual({ theme: 'dark' });
    });

    it('ignores corrupt JSON and keeps the initial value', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":' });

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.get()).toEqual({ theme: 'dark' });
      expect(settings$.isHydrated.get()).toBe(true);
    });

    it('treats a synchronously throwing getItem as nothing stored', () => {
      const storage: StorageAdapter = {
        getItem: () => {
          throw new Error('read failed');
        },
        setItem: vi.fn(),
      };

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.get()).toEqual({ theme: 'dark' });
      expect(settings$.isHydrated.get()).toBe(true);
    });

    it('still writes later changes to storage whose getItem threw', () => {
      const storage = {
        getItem: (): string | null => {
          throw new Error('read failed');
        },
        setItem: vi.fn(),
      };
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      settings$.theme.set('light');

      expect(storage.setItem).toHaveBeenCalledWith('settings', '{"theme":"light"}');
    });

    it('still writes later changes to localStorage when its getItem threw', () => {
      const setItem = vi.fn();
      vi.stubGlobal('localStorage', {
        getItem: () => {
          throw new Error('read failed');
        },
        setItem,
      });
      const theme$ = pod('dark', { persist: persist('theme') });

      theme$.set('light');

      expect(theme$.isHydrated.get()).toBe(true);
      expect(setItem).toHaveBeenCalledWith('theme', '"light"');
    });

    it('does not touch localStorage when an explicit storage is given', () => {
      const localStorageGetItem = vi.fn(() => null);
      vi.stubGlobal('localStorage', { getItem: localStorageGetItem, setItem: vi.fn() });
      const { storage } = createSyncStorage({ settings: '{"theme":"light"}' });

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.theme.get()).toBe('light');
      expect(localStorageGetItem).not.toHaveBeenCalled();
    });
  });

  describe('failed writes', () => {
    it('does not throw from .set() when setItem throws (quota exceeded)', () => {
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      };
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(() => settings$.theme.set('light')).not.toThrow();
      expect(settings$.theme.get()).toBe('light');
    });

    it('causes no unhandled rejection when setItem returns a rejected promise', async () => {
      const onUnhandledRejection = vi.fn();
      process.on('unhandledRejection', onUnhandledRejection);
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: () => Promise.reject(new Error('QuotaExceededError')),
      };
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      settings$.theme.set('light');
      await waitForPendingCallbacks();
      process.off('unhandledRejection', onUnhandledRejection);

      expect(onUnhandledRejection).not.toHaveBeenCalled();
      expect(settings$.theme.get()).toBe('light');
    });
  });

  describe('interaction with launchPods() and restorePods()', () => {
    it('writes to storage exactly once for several changes inside one launchPods()', () => {
      const { storage, entries } = createSyncStorage();
      const settings$ = pod(
        { theme: 'dark', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );

      launchPods(() => {
        settings$.theme.set('light');
        settings$.fontSize.set(18);
      });

      expect(storage.setItem).toHaveBeenCalledTimes(1);
      expect(entries.get('settings')).toBe('{"theme":"light","fontSize":18}');
    });

    it('writes the initial value back to storage when restorePods() resets the pod', () => {
      const { storage, entries } = createSyncStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });
      settings$.theme.set('light');

      restorePods();

      expect(settings$.theme.get()).toBe('dark');
      expect(entries.get('settings')).toBe('{"theme":"dark"}');
    });
  });

  describe('a stored value from before the pod gained a field', () => {
    it('keeps the default of a field the stored value does not have', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"dark"}' });

      const settings$ = pod(
        { theme: 'light', fontSize: 14, notifications: { email: true } },
        { persist: persist({ key: 'settings', storage }) },
      );

      expect(settings$.get()).toEqual({
        theme: 'dark',
        fontSize: 14,
        notifications: { email: true },
      });
    });

    it('lets the stored value win for every field it has', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"dark","fontSize":18}' });

      const settings$ = pod(
        { theme: 'light', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );

      expect(settings$.get()).toEqual({ theme: 'dark', fontSize: 18 });
    });

    it('takes a stored field whole: fields are laid over at the top only', () => {
      const { storage } = createSyncStorage({ settings: '{"notifications":{"email":false}}' });

      const settings$ = pod(
        { notifications: { email: true, push: true } },
        { persist: persist({ key: 'settings', storage }) },
      );

      expect(settings$.get()).toEqual({ notifications: { email: false } });
    });

    it('keeps a stored field the pod no longer starts with', () => {
      const { storage } = createSyncStorage({ settings: '{"theme":"dark","legacy":1}' });

      const settings$ = pod({ theme: 'light' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.get()).toEqual({ theme: 'dark', legacy: 1 });
    });

    it('writes the fields it kept together with the next change', () => {
      const { storage, entries } = createSyncStorage({ settings: '{"theme":"dark"}' });
      const settings$ = pod(
        { theme: 'light', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );
      expect(storage.setItem).not.toHaveBeenCalled();

      settings$.theme.set('contrast');

      expect(entries.get('settings')).toBe('{"theme":"contrast","fontSize":14}');
    });

    it('takes a stored list whole', () => {
      const { storage } = createSyncStorage({ tags: '["a"]' });

      const tags$ = pod(['x', 'y', 'z'], { persist: persist({ key: 'tags', storage }) });

      expect(tags$.get()).toEqual(['a']);
    });

    it('takes the stored value whole when it or the pod holds no object', () => {
      const { storage } = createSyncStorage({ count: '5', user: '{"name":"Ada"}', draft: 'null' });

      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });
      const user$ = pod<{ name: string } | null>(null, {
        persist: persist({ key: 'user', storage }),
      });
      const draft$ = pod<{ text: string } | null>(
        { text: '' },
        { persist: persist({ key: 'draft', storage }) },
      );

      expect(count$.get()).toBe(5);
      expect(user$.get()).toEqual({ name: 'Ada' });
      expect(draft$.get()).toBeNull();
    });

    it('takes a stored Map whole', () => {
      const { storage } = createSyncStorage({
        scores: serializeValue(new Map([['ada', 1]])),
      });

      const scores$ = pod(new Map([['grace', 2]]), {
        persist: persist({ key: 'scores', storage }),
      });

      expect(Array.from(scores$.get())).toEqual([['ada', 1]]);
    });

    it('lays an asynchronously read value over what the pod holds by then', async () => {
      const { storage, resolveRead } = createDeferredStorage();
      const settings$ = pod(
        { theme: 'light', fontSize: 14 },
        { persist: persist({ key: 'settings', storage }) },
      );
      settings$.fontSize.set(20);

      resolveRead('{"theme":"dark"}');
      await liftoff(settings$.isHydrated);

      expect(settings$.get()).toEqual({ theme: 'dark', fontSize: 20 });
    });
  });

  describe('Map, Set and Date values', () => {
    it('restores Map, Set and Date in a second pod that shares the storage key', () => {
      const { storage } = createSyncStorage();
      const initialValue = {
        tags: new Set<string>(),
        scores: new Map<string, number>(),
        updatedAt: new Date(0),
      };
      const writer$ = pod(initialValue, { persist: persist({ key: 'profile', storage }) });

      writer$.set({
        tags: new Set(['admin', 'beta']),
        scores: new Map([['ada', 99]]),
        updatedAt: new Date('2024-05-01T12:00:00.000Z'),
      });
      const reader$ = pod(initialValue, { persist: persist({ key: 'profile', storage }) });

      expect(reader$.tags.get()).toEqual(new Set(['admin', 'beta']));
      expect(reader$.scores.get()).toEqual(new Map([['ada', 99]]));
      expect(reader$.updatedAt.get()).toEqual(new Date('2024-05-01T12:00:00.000Z'));
    });
  });
});

describe('serializeValue() / deserializeValue()', () => {
  it('round-trips a Map', () => {
    const original = new Map<unknown, unknown>([
      ['ada', 1],
      [2, { nested: true }],
    ]);

    const restored = deserializeValue(serializeValue(original));

    expect(restored).toBeInstanceOf(Map);
    expect(restored).toEqual(original);
  });

  it('round-trips a Set', () => {
    const original = new Set(['a', 'b', 3]);

    const restored = deserializeValue(serializeValue(original));

    expect(restored).toBeInstanceOf(Set);
    expect(restored).toEqual(original);
  });

  it('round-trips a Date and stores it as an ISO string', () => {
    const original = new Date('2024-05-01T12:00:00.000Z');

    const serialized = serializeValue(original);

    expect(serialized).toBe('{"__type":"Date","value":"2024-05-01T12:00:00.000Z"}');
    expect(deserializeValue(serialized)).toEqual(original);
  });

  it('tags a Map as { __type: "Map", value: [...entries] }', () => {
    expect(serializeValue(new Map([['a', 1]]))).toBe('{"__type":"Map","value":[["a",1]]}');
  });

  it('round-trips nested combinations of Map, Set and Date', () => {
    const original = [
      {
        lookup: new Map<string, unknown>([
          ['createdAt', new Date('2020-01-01T00:00:00.000Z')],
          ['members', new Set([new Date('2021-06-15T08:30:00.000Z')])],
          ['inner', new Map([['deep', [1, 2, 3]]])],
        ]),
      },
      new Set([new Map([[{ id: 1 }, 'object key']])]),
    ];

    expect(deserializeValue(serializeValue(original))).toEqual(original);
  });

  it('returns a tagged object with an unknown __type as it is', () => {
    const serialized = '{"__type":"Temporal","value":"2024-05-01"}';

    expect(deserializeValue(serialized)).toEqual({ __type: 'Temporal', value: '2024-05-01' });
  });

  it('round-trips primitive values and null', () => {
    expect(deserializeValue(serializeValue(42))).toBe(42);
    expect(deserializeValue(serializeValue('text'))).toBe('text');
    expect(deserializeValue(serializeValue(null))).toBeNull();
  });

  it('leaves plain JSON values untouched', () => {
    const original = { name: 'Ada', age: 36, active: true, partner: null, tags: ['x'] };

    expect(deserializeValue(serializeValue(original))).toEqual(original);
  });
});
