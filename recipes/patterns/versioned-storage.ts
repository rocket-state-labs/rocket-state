/**
 * Stored state that survives a change of shape, and storage of any kind.
 *
 * The gap it fills: a persisted pod lays a stored object over its defaults at the top
 * level, which covers a field that was added. It has no version and no migration for
 * a field that was renamed, moved or changed type. Zustand's `persist` has `version`
 * and `migrate`; Legend-State has persistence plugins for many kinds of storage.
 *
 * `persist()` takes any object with `getItem` and `setItem`, synchronous or not. So
 * both are a wrapper around a storage: this one stores `{ version, value }` and runs
 * your `migrate` on the way in.
 */
import type { StorageAdapter } from 'rocket-state';

interface Envelope {
  version: number;
  /** What the pod itself wrote: its own JSON, kept as text. */
  value: string;
}

// #region snippet
export function versionedStorage(
  storage: StorageAdapter,
  version: number,
  /** Receives the stored value as parsed JSON and the version it was stored with. */
  migrate: (storedValue: unknown, storedVersion: number) => unknown,
): StorageAdapter {
  const open = (stored: string | null | undefined): string | null => {
    if (typeof stored !== 'string') {
      return null;
    }
    const envelope = JSON.parse(stored) as Partial<Envelope>;
    // Stored before this wrapper was added: the pod's own JSON, which counts as version 0
    const storedVersion = typeof envelope.version === 'number' ? envelope.version : 0;
    const value = typeof envelope.value === 'string' ? envelope.value : stored;
    return storedVersion === version
      ? value
      : JSON.stringify(migrate(JSON.parse(value), storedVersion));
  };
  return {
    getItem(key) {
      const stored = storage.getItem(key);
      return stored instanceof Promise ? stored.then(open) : open(stored);
    },
    setItem: (key, value) => storage.setItem(key, JSON.stringify({ version, value })),
    removeItem: (key) => storage.removeItem?.(key),
  };
}
// #endregion snippet

/** Storage that lasts as long as the tab: `{ persist: persist({ key, storage: sessionStorageAdapter() }) }`. */
export function sessionStorageAdapter(): StorageAdapter {
  return {
    getItem: (key) => sessionStorage.getItem(key),
    setItem: (key, value) => sessionStorage.setItem(key, value),
    removeItem: (key) => sessionStorage.removeItem(key),
  };
}

/**
 * Writes at most once per `waitMs`, with the latest value: for storage that is slow
 * to write (a file, IndexedDB, a server) under a pod that changes on every keystroke.
 */
export function debouncedStorage(storage: StorageAdapter, waitMs: number): StorageAdapter {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    getItem: (key) => storage.getItem(key),
    setItem(key, value) {
      clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => void storage.setItem(key, value), waitMs),
      );
    },
  };
}

// React Native's AsyncStorage and MMKV already have the shape `persist()` asks for:
//
//   import AsyncStorage from '@react-native-async-storage/async-storage';
//   pod(defaults, { persist: persist({ key: 'settings', storage: AsyncStorage }) });
//
//   const mmkv = new MMKV();
//   const mmkvStorage = {
//     getItem: (key: string) => mmkv.getString(key),
//     setItem: (key: string, value: string) => mmkv.set(key, value),
//   };
