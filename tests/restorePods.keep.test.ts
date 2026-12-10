import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { getPodNode } from '../src/handle';

describe('restorePods(): what a reset keeps and what it may not break', () => {
  afterEach(() => {
    restorePods();
  });

  describe('{ except } with a pod inside the state', () => {
    it('writes the root once: a reader of the pod that is kept is not woken', () => {
      const state$ = pod({ user: { name: 'guest' }, cart: 0 });
      state$.user.name.set('Ada');
      state$.cart.set(3);
      const namesSeen: string[] = [];
      satellite(() => {
        namesSeen.push(state$.user.name.get());
      });

      restorePods({ except: [state$.user.name] });

      expect(state$.get()).toEqual({ user: { name: 'Ada' }, cart: 0 });
      expect(namesSeen).toEqual(['Ada']);
    });

    it('keeps the pod it was handed attached, with its value', () => {
      const state$ = pod({ user: { name: 'guest' }, cart: 0 });
      const name$ = state$.user.name;
      name$.set('Ada');

      restorePods({ except: [name$] });
      name$.set('Grace');

      expect(state$.user.name.get()).toBe('Grace');
      expect(state$.user.name).toBe(name$);
    });

    it('resets the pod at the next restorePods() that does not list it', () => {
      const state$ = pod({ user: { name: 'guest' }, cart: 0 });
      state$.user.name.set('Ada');
      restorePods({ except: [state$.user.name] });

      restorePods();

      expect(state$.get()).toEqual({ user: { name: 'guest' }, cart: 0 });
    });

    it('keeps two pods of one root', () => {
      const state$ = pod({ theme: 'light', units: 'kg', session: 'guest' });
      launchPods(() => {
        state$.theme.set('dark');
        state$.units.set('lb');
        state$.session.set('Ada');
      });

      restorePods({ except: [state$.theme, state$.units] });

      expect(state$.get()).toEqual({ theme: 'dark', units: 'lb', session: 'guest' });
    });

    it('keeps a key that holds undefined a key: an explicit clear is not the same as no key', () => {
      const state$ = pod<{
        local: { density: string; sidebar?: string | undefined };
        session: string;
      }>({ local: { density: 'normal' }, session: 'guest' });
      state$.local.set({ density: 'compact', sidebar: undefined });
      state$.session.set('active');

      restorePods({ except: [state$.local.sidebar] });

      expect(state$.session.get()).toBe('guest');
      expect(state$.local.density.get()).toBe('normal');
      expect('sidebar' in state$.local.get()).toBe(true);
    });

    it('adds no key for a listed pod whose key its parent does not have', () => {
      const state$ = pod<{ local: { density: string; sidebar?: string }; session: string }>({
        local: { density: 'normal' },
        session: 'guest',
      });
      state$.session.set('active');

      restorePods({ except: [state$.local.sidebar] });

      expect(state$.get()).toEqual({ local: { density: 'normal' }, session: 'guest' });
      expect('sidebar' in state$.local.get()).toBe(false);
    });

    it('gives a listed pod no key back that the app took away: it keeps having none', () => {
      const workspace$ = pod<{
        account: string;
        region: { currency?: string; language: string };
      }>({ account: 'guest', region: { currency: 'USD', language: 'en' } });
      workspace$.account.set('signed-in');
      workspace$.region.set({ language: 'fr' });

      restorePods({ except: [workspace$.region.currency] });

      expect(workspace$.get()).toEqual({ account: 'guest', region: { language: 'en' } });
      expect('currency' in workspace$.region.get()).toBe(false);
    });

    it('marks the root with who reset it and which pods were left out', () => {
      const state$ = pod({ theme: 'light', session: 'guest' });
      state$.session.set('Ada');

      restorePods({ except: [state$.theme] });

      const mark = getPodNode(state$).resetBy as [unknown, unknown[]];
      expect(mark[0]).toBe(true);
      expect(mark[1]).toEqual([getPodNode(state$.theme)]);
    });

    it('is still reached by a bare restorePods() after one that left a pod of it out', () => {
      const state$ = pod({ theme: 'light', session: 'guest' });
      state$.session.set('Ada');
      restorePods({ except: [state$.theme] });
      // (It holds what it was created with, and is in the registry all the same)
      expect(getPodNode(state$).modifiedReference).toBeDefined();

      restorePods();

      expect(getPodNode(state$).resetBy).toBe(true);
      expect(getPodNode(state$).modifiedReference).toBeUndefined();
    });

    it('leaves out of a reset only what every reset so far has left out', () => {
      const state$ = pod({ a: { x: 1, y: 1 }, b: 1, c: 1 });
      const keptBy = (): unknown[] => (getPodNode(state$).resetBy as [unknown, unknown[]])[1];
      state$.c.set(2);

      restorePods({ except: [state$.a, state$.b] });
      expect(keptBy()).toEqual([getPodNode(state$.a), getPodNode(state$.b)]);

      // A pod below one that was left out, and one that was not left out before
      restorePods({ except: [state$.a.x, state$.c] });
      expect(keptBy()).toEqual([getPodNode(state$.a.x)]);

      // A pod above one that was left out
      restorePods({ except: [state$.a] });
      expect(keptBy()).toEqual([getPodNode(state$.a.x)]);

      state$.reset();
      restorePods({ except: [state$.a] });
      expect(keptBy()).toEqual([]);
    });

    it('builds an object around a kept field whose parent was created as a string', () => {
      const app$ = pod<{ options: string | { theme: string }; session: string }>({
        options: 'auto',
        session: 'guest',
      });
      app$.options.set({ theme: 'dark' });
      app$.session.set('Ada');
      const theme$ = (app$.options as unknown as { theme: { get(): string } }).theme;

      expect(() => restorePods({ except: [theme$ as never] })).not.toThrow();

      expect(app$.get()).toEqual({ options: { theme: 'dark' }, session: 'guest' });
    });
  });

  describe('{ except } with a pod inside a list', () => {
    it('keeps the whole list when a row that was added is listed, and the row stays attached', () => {
      const workbench$ = pod<{ session: string | null; tabs: Array<{ id: string }> }>({
        session: null,
        tabs: [{ id: 'home' }],
      });
      workbench$.session.set('Ada');
      workbench$.tabs.push({ id: 'help' });
      const helpTab$ = workbench$.tabs[1];

      restorePods({ except: [helpTab$] });

      expect(workbench$.session.get()).toBeNull();
      expect(helpTab$.get()).toEqual({ id: 'help' });
      expect(workbench$.tabs.get()).toEqual([{ id: 'home' }, { id: 'help' }]);
    });

    it('keeps the whole list when a field of a row that moved is listed', () => {
      const state$ = pod({
        rows: [
          { id: 'a', draft: '' },
          { id: 'b', draft: '' },
        ],
        session: 'guest',
      });
      const draft$ = state$.rows[1].draft;
      state$.rows.remove((row) => row.id === 'a');
      draft$.set('unsaved');
      state$.session.set('Ada');

      restorePods({ except: [draft$] });

      expect(state$.session.get()).toBe('guest');
      expect(draft$.get()).toBe('unsaved');
      // Not written into the row that is first in the list's initial value
      expect(state$.rows.get()).toEqual([{ id: 'b', draft: 'unsaved' }]);
    });

    it('leaves a root that is a list as it is when one of its rows is listed', () => {
      const todos$ = pod([{ title: 'a' }]);
      todos$.push({ title: 'b' });

      restorePods({ except: [todos$[1]] });

      expect(todos$.get()).toEqual([{ title: 'a' }, { title: 'b' }]);
    });
  });

  describe('{ except } with a computed pod', () => {
    it('resets everything although the listed field of a computed pod cannot be worked out', () => {
      const session$ = pod<{ account: string | null }>({ account: null });
      const sidebar$ = pod({ status: 'online' });
      const detail$ = pod(() => {
        if (sidebar$.status.get() === 'offline') {
          throw new Error('Sidebar service unavailable');
        }
        return { badge: 'Connected' };
      });
      session$.account.set('Ada');
      sidebar$.status.set('offline');

      expect(() => restorePods({ except: [detail$.badge] })).not.toThrow();

      expect(session$.account.get()).toBeNull();
      expect(sidebar$.status.get()).toBe('online');
    });
  });

  describe('what is not a pod', () => {
    it('is refused before any pod is reset', () => {
      const session$ = pod('guest');
      session$.set('Ada');
      const notAPod = { get: () => 0, peek: () => 0, snapshot: () => 0 };

      expect(() => restorePods({ only: [session$, notAPod] })).toThrow(
        'Rocket State: restorePods() takes pods',
      );

      expect(session$.get()).toBe('Ada');
    });

    it('is refused in { except } too, with every pod left as it was', () => {
      const session$ = pod('guest');
      session$.set('Ada');
      const notAPod = { get: () => 0, peek: () => 0, snapshot: () => 0 };

      expect(() => restorePods({ except: [notAPod] })).toThrow(TypeError);

      expect(session$.get()).toBe('Ada');
    });
  });

  describe('{ only } with a child pod', () => {
    it('takes a key away again that the pod was created without', () => {
      const order$ = pod<{ shipping: { instruction?: string } }>({ shipping: {} });
      order$.shipping.instruction.set('Side entrance');

      restorePods({ only: [order$.shipping.instruction] });

      expect('instruction' in order$.shipping.get()).toBe(false);
      expect(order$.shipping.instruction.get()).toBeUndefined();
    });

    it('does the same for .reset() on the child pod, and wakes its reader once', () => {
      const order$ = pod<{ shipping: { instruction?: string; floor: number } }>({
        shipping: { floor: 1 },
      });
      order$.shipping.instruction.set('Side entrance');
      const listener = vi.fn();
      order$.shipping.instruction.onChange(listener);

      order$.shipping.instruction.reset();

      expect(order$.shipping.get()).toEqual({ floor: 1 });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(undefined, 'Side entrance');
    });

    it('puts a key back to its first value when the pod was created with it', () => {
      const order$ = pod<{ shipping: { instruction: string | undefined } }>({
        shipping: { instruction: undefined },
      });
      order$.shipping.instruction.set('Side entrance');

      order$.shipping.instruction.reset();

      expect(order$.shipping.get()).toEqual({ instruction: undefined });
      expect('instruction' in order$.shipping.get()).toBe(true);
    });

    it('cuts a list back to its first length, and lets go of the rows that are cut off', () => {
      const rows$ = pod([{ id: 'a' }, { id: 'b' }]);
      rows$.push({ id: 'c' });
      const third$ = rows$[2];
      const idsSeen: Array<string | undefined> = [];
      satellite(() => {
        idsSeen.push(rows$[2]?.id.get());
      });

      restorePods({ only: [rows$.length] });

      expect(rows$.get()).toEqual([{ id: 'a' }, { id: 'b' }]);
      expect(rows$.length.get()).toBe(2);
      expect(third$.peek()).toBeUndefined();
      expect(idsSeen).toEqual(['c', undefined]);
    });
  });

  describe('a pod that is written and restored again and again', () => {
    it('is in the registry once, however often that happens', () => {
      const durable$ = pod({ count: 0 });
      const node = getPodNode(durable$);

      for (let round = 0; round < 3; round += 1) {
        durable$.count.set(1);
        expect(node.modifiedReference).toBeDefined();
        restorePods({ only: [durable$] });
        expect(node.modifiedReference).toBeUndefined();
      }

      expect(durable$.count.get()).toBe(0);
    });
  });
});
