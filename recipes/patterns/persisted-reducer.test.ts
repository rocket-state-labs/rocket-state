import { afterEach, describe, expect, it, vi } from 'vitest';
import { persist, restorePods, type StorageAdapter } from 'rocket-state';
import { persistedReducerPod } from './persisted-reducer';

type Theme = 'light' | 'dark';
interface Settings {
  theme: Theme;
  fontSize: number;
}
type SettingsAction = { type: 'setTheme'; theme: Theme } | { type: 'grow' };

function settingsReducer(state: Settings, action: SettingsAction): Settings {
  return action.type === 'setTheme'
    ? { ...state, theme: action.theme }
    : { ...state, fontSize: state.fontSize + 1 };
}
const DEFAULTS: Settings = { theme: 'light', fontSize: 14 };

function createMemoryStorage(entries: Record<string, string> = {}) {
  const stored = new Map(Object.entries(entries));
  const storage: StorageAdapter = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => void stored.set(key, value),
  };
  return { storage, stored };
}

describe('a reducer pod whose state survives a reload', () => {
  afterEach(() => {
    restorePods();
  });

  it('writes every new state to storage', () => {
    const { storage, stored } = createMemoryStorage();
    const settings$ = persistedReducerPod(settingsReducer, DEFAULTS, {
      persist: persist({ key: 'settings', storage }),
    });

    settings$.dispatch((type) => ({ type: type.setTheme, theme: 'dark' }));

    expect(stored.get('settings')).toBe('{"theme":"dark","fontSize":14}');
  });

  it('starts from what an earlier session stored', () => {
    const { storage } = createMemoryStorage({ settings: '{"theme":"dark","fontSize":20}' });

    const settings$ = persistedReducerPod(settingsReducer, DEFAULTS, {
      persist: persist({ key: 'settings', storage }),
    });

    expect(settings$.get()).toEqual({ theme: 'dark', fontSize: 20 });
    settings$.dispatch((type) => ({ type: type.grow }));
    expect(settings$.fontSize.get()).toBe(21);
  });

  it('applies stored state that arrives later, and hides its own action from your middleware', async () => {
    const storage: StorageAdapter = {
      getItem: async () => '{"theme":"dark","fontSize":18}',
      setItem: async () => {},
    };
    const seenByMiddleware = vi.fn();
    const settings$ = persistedReducerPod(settingsReducer, DEFAULTS, {
      persist: persist({ key: 'settings', storage }),
      middleware: [seenByMiddleware],
    });
    expect(settings$.theme.get()).toBe('light');

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(settings$.get()).toEqual({ theme: 'dark', fontSize: 18 });
    expect(seenByMiddleware).not.toHaveBeenCalled();
  });
});
