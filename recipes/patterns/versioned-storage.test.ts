import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { persist, pod, restorePods, type StorageAdapter } from 'rocket-state';
import { debouncedStorage, versionedStorage } from './versioned-storage';

function createMemoryStorage(entries: Record<string, string> = {}) {
  const stored = new Map(Object.entries(entries));
  const storage: StorageAdapter = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => void stored.set(key, value),
  };
  return { storage, stored };
}

interface SettingsV2 {
  appearance: { theme: string };
  fontSize: number;
}
/** Version 1 kept `theme` at the top; version 2 moved it under `appearance`. */
function migrate(stored: unknown, storedVersion: number): SettingsV2 {
  const value = stored as { theme?: string; fontSize?: number } & Partial<SettingsV2>;
  return storedVersion < 2
    ? { appearance: { theme: value.theme ?? 'light' }, fontSize: value.fontSize ?? 14 }
    : (value as SettingsV2);
}
const DEFAULTS: SettingsV2 = { appearance: { theme: 'light' }, fontSize: 14 };

describe('stored state that survives a change of shape', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    restorePods();
  });

  it('migrates what an older release stored', () => {
    const { storage } = createMemoryStorage({
      settings: JSON.stringify({ version: 1, value: '{"theme":"dark","fontSize":18}' }),
    });

    const settings$ = pod(DEFAULTS, {
      persist: persist({ key: 'settings', storage: versionedStorage(storage, 2, migrate) }),
    });

    expect(settings$.get()).toEqual({ appearance: { theme: 'dark' }, fontSize: 18 });
  });

  it('migrates what was stored before there was a version at all', () => {
    const { storage } = createMemoryStorage({ settings: '{"theme":"dark"}' });

    const settings$ = pod(DEFAULTS, {
      persist: persist({ key: 'settings', storage: versionedStorage(storage, 2, migrate) }),
    });

    expect(settings$.appearance.theme.get()).toBe('dark');
  });

  it('stores the current version, and reads it back without migrating', () => {
    const { storage, stored } = createMemoryStorage();
    const migrateSpy = vi.fn(migrate);
    const versioned = versionedStorage(storage, 2, migrateSpy);
    const settings$ = pod(DEFAULTS, { persist: persist({ key: 'settings', storage: versioned }) });

    settings$.fontSize.set(20);
    const reloaded$ = pod(DEFAULTS, { persist: persist({ key: 'settings', storage: versioned }) });

    expect(JSON.parse(stored.get('settings') as string).version).toBe(2);
    expect(reloaded$.fontSize.get()).toBe(20);
    expect(migrateSpy).not.toHaveBeenCalled();
  });

  it('works with storage that answers later', async () => {
    const storage: StorageAdapter = {
      getItem: async () => JSON.stringify({ version: 1, value: '{"theme":"dark"}' }),
      setItem: async () => {},
    };

    const settings$ = pod(DEFAULTS, {
      persist: persist({ key: 'settings', storage: versionedStorage(storage, 2, migrate) }),
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(settings$.appearance.theme.get()).toBe('dark');
  });

  it('writes a busy pod once per pause, with its latest value', () => {
    const { storage, stored } = createMemoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    const draft$ = pod(
      { text: '' },
      { persist: persist({ key: 'draft', storage: debouncedStorage(storage, 500) }) },
    );

    for (const text of ['L', 'Li', 'Lif', 'Lift']) {
      draft$.text.set(text);
    }
    vi.advanceTimersByTime(500);

    expect(setItem).toHaveBeenCalledTimes(1);
    expect(stored.get('draft')).toBe('{"text":"Lift"}');
  });
});
