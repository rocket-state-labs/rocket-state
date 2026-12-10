import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, persist, satellite, restorePods } from '../src';
import { getPodNode } from '../src/handle';

/** In-memory synchronous storage (behaves like `localStorage`). */
function createMemoryStorage(initialEntries: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initialEntries));
  const storage = {
    getItem: (key: string): string | null => entries.get(key) ?? null,
    setItem: vi.fn((key: string, value: string): void => {
      entries.set(key, value);
    }),
  };
  return { storage, entries };
}

describe('restorePods()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a bare call', () => {
    it('resets a modified primitive pod to its creation-time value', () => {
      const count$ = pod(0);
      count$.set(5);

      restorePods();

      expect(count$.get()).toBe(0);
    });

    it('resets a pod modified through a nested child pod', () => {
      const initialState = { user: { name: 'Grace' } };
      const state$ = pod(initialState);
      state$.user.name.set('Ada');

      restorePods();

      expect(state$.get()).toBe(initialState);
      expect(state$.user.name.get()).toBe('Grace');
    });

    it('resets a modified array pod', () => {
      const tags$ = pod(['a']);
      tags$.push('b');
      tags$[0].set('z');

      restorePods();

      expect(tags$.get()).toEqual(['a']);
      expect(tags$.length.get()).toBe(1);
    });

    it('resets every modified pod in one launch', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      firstName$.set('Grace');
      lastName$.set('Hopper');
      const fullNames: string[] = [];

      satellite(() => {
        fullNames.push(`${firstName$.get()} ${lastName$.get()}`);
      });
      restorePods();

      expect(fullNames).toEqual(['Grace Hopper', 'Ada Lovelace']);
    });

    it('does not notify readers of a pod that was never modified', () => {
      const count$ = pod(0);
      const reader = vi.fn();

      satellite(() => {
        reader(count$.get());
      });
      restorePods();

      expect(reader).toHaveBeenCalledTimes(1);
    });

    it('restores a pod again after it is modified again', () => {
      const count$ = pod(0);
      count$.set(1);
      restorePods();

      count$.set(2);
      restorePods();

      expect(count$.get()).toBe(0);
    });

    it('resets a pod loaded with .hydrate() to its creation-time value', () => {
      const appState$ = pod({ selected: 1, theme: 'dark' });
      appState$.hydrate({ selected: 2, theme: 'light' });

      restorePods();

      expect(appState$.get()).toEqual({ selected: 1, theme: 'dark' });
    });

    it('skips pods created with { restorable: false }', () => {
      const localDraft$ = pod({ text: '' }, { restorable: false });
      localDraft$.text.set('unsaved');

      restorePods();

      expect(localDraft$.text.get()).toBe('unsaved');
    });

    it('registers only the root when a child pod is written, never the child itself', () => {
      const appState$ = pod({ user: { name: 'Ada' } });

      appState$.user.name.set('Grace');

      expect(getPodNode(appState$).modifiedReference).toBeDefined();
      expect(getPodNode(appState$.user).modifiedReference).toBeUndefined();
      expect(getPodNode(appState$.user.name).modifiedReference).toBeUndefined();
    });

    it('leaves a removed list item’s pod alone after it is written on its own', () => {
      const removedItem = { title: 'removed' };
      const keptItem = { title: 'kept' };
      const todos$ = pod([removedItem, keptItem]);
      const removedTodo$ = todos$[0];
      todos$[1].get();

      todos$.remove((todo) => todo === removedItem);
      removedTodo$.title.set('edited after removal');
      restorePods();

      expect(removedTodo$.title.get()).toBe('edited after removal');
      expect(todos$.get()).toEqual([removedItem, keptItem]);
    });
  });

  describe('{ except }', () => {
    it('skips the listed pods and resets the others', () => {
      const settings$ = pod({ theme: 'dark' });
      const session$ = pod({ token: '' });
      settings$.theme.set('light');
      session$.token.set('secret');

      restorePods({ except: [settings$] });

      expect(settings$.theme.get()).toBe('light');
      expect(session$.token.get()).toBe('');
    });

    it('still skips pods created with { restorable: false }', () => {
      const localDraft$ = pod('', { restorable: false });
      const session$ = pod('');
      localDraft$.set('unsaved');
      session$.set('secret');

      restorePods({ except: [session$] });

      expect(localDraft$.get()).toBe('unsaved');
      expect(session$.get()).toBe('secret');
    });

    it('resets an excluded pod on a later bare call', () => {
      const settings$ = pod('dark');
      settings$.set('light');
      restorePods({ except: [settings$] });

      restorePods();

      expect(settings$.get()).toBe('dark');
    });

    describe('with a child pod', () => {
      it('keeps the excluded child value while a modified sibling key resets', () => {
        const state$ = pod({ user: { name: 'a' }, other: 1 });
        state$.user.name.set('b');
        state$.other.set(2);

        restorePods({ except: [state$.user] });

        expect(state$.user.name.get()).toBe('b');
        expect(state$.other.get()).toBe(1);
        expect(state$.get()).toEqual({ user: { name: 'b' }, other: 1 });
      });

      it('leaves an excluded child that was never modified at its creation-time value', () => {
        const initialState = { user: { name: 'a' }, other: 1 };
        const state$ = pod(initialState);
        state$.other.set(2);

        restorePods({ except: [state$.user] });

        expect(state$.user.get()).toBe(initialState.user);
        expect(state$.get()).toBe(initialState);
      });

      it('keeps an excluded root and an excluded child of another root together', () => {
        const settings$ = pod({ theme: 'dark' });
        const state$ = pod({ user: { name: 'a' }, other: 1 });
        settings$.theme.set('light');
        state$.user.name.set('b');
        state$.other.set(2);

        restorePods({ except: [settings$, state$.user] });

        expect(settings$.theme.get()).toBe('light');
        expect(state$.get()).toEqual({ user: { name: 'b' }, other: 1 });
      });

      it('runs a satellite reading a sibling of the excluded child once for the whole call', () => {
        const state$ = pod({ user: { name: 'a' }, other: 1 });
        state$.user.name.set('b');
        state$.other.set(2);
        const otherReader = vi.fn();

        satellite(() => {
          otherReader(state$.other.get());
        });
        restorePods({ except: [state$.user] });

        expect(otherReader).toHaveBeenCalledTimes(2);
        expect(otherReader).toHaveBeenLastCalledWith(1);
      });

      it('leaves the root restorable, so a later bare call resets the kept child too', () => {
        const initialState = { user: { name: 'a' }, other: 1 };
        const state$ = pod(initialState);
        state$.user.name.set('b');
        state$.other.set(2);
        restorePods({ except: [state$.user] });

        restorePods();

        expect(state$.get()).toBe(initialState);
        expect(state$.user.name.get()).toBe('a');
      });
    });
  });

  describe('{ only }', () => {
    it('resets just the listed pods', () => {
      const cart$ = pod({ items: ['book'] });
      const settings$ = pod({ theme: 'dark' });
      cart$.items.push('pen');
      settings$.theme.set('light');

      restorePods({ only: [cart$] });

      expect(cart$.items.get()).toEqual(['book']);
      expect(settings$.theme.get()).toBe('light');
    });

    it('resets a child pod without touching its siblings', () => {
      const state$ = pod({ user: { name: 'Grace' }, theme: 'dark' });
      state$.user.name.set('Ada');
      state$.theme.set('light');

      restorePods({ only: [state$.user] });

      expect(state$.get()).toEqual({ user: { name: 'Grace' }, theme: 'light' });
    });

    it('resets a primitive pod', () => {
      const count$ = pod(0);
      count$.set(3);

      restorePods({ only: [count$] });

      expect(count$.get()).toBe(0);
    });

    it('does nothing for a listed pod that was never modified', () => {
      const count$ = pod(0);
      const reader = vi.fn();

      satellite(() => {
        reader(count$.get());
      });
      restorePods({ only: [count$] });

      expect(reader).toHaveBeenCalledTimes(1);
      expect(count$.get()).toBe(0);
    });

    it('resets a pod created with { restorable: false }', () => {
      const localDraft$ = pod({ text: '' }, { restorable: false });
      localDraft$.text.set('unsaved');

      restorePods({ only: [localDraft$] });

      expect(localDraft$.text.get()).toBe('');
    });

    it('resets the listed pods in one launch', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      firstName$.set('Grace');
      lastName$.set('Hopper');
      const fullNames: string[] = [];

      satellite(() => {
        fullNames.push(`${firstName$.get()} ${lastName$.get()}`);
      });
      restorePods({ only: [firstName$, lastName$] });

      expect(fullNames).toEqual(['Grace Hopper', 'Ada Lovelace']);
    });

    it('unregisters the listed pod so a later bare call leaves it alone', () => {
      const count$ = pod(0);
      count$.set(1);
      restorePods({ only: [count$] });
      const reader = vi.fn();

      satellite(() => {
        reader(count$.get());
      });
      restorePods();

      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('persisted pods', () => {
    it('writes the creation-time value to storage', () => {
      const { storage, entries } = createMemoryStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });
      settings$.theme.set('light');

      restorePods();

      expect(entries.get('settings')).toBe('{"theme":"dark"}');
      expect(storage.setItem).toHaveBeenLastCalledWith('settings', '{"theme":"dark"}');
    });

    it('resets a value loaded from storage to the creation-time value', () => {
      const { storage, entries } = createMemoryStorage({ settings: '{"theme":"light"}' });
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });
      expect(settings$.theme.get()).toBe('light');

      restorePods();

      expect(settings$.theme.get()).toBe('dark');
      expect(entries.get('settings')).toBe('{"theme":"dark"}');
    });

    it('leaves the isHydrated status untouched', () => {
      const { storage } = createMemoryStorage();
      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });
      settings$.theme.set('light');

      restorePods();

      expect(settings$.isHydrated.get()).toBe(true);
    });
  });
});
