import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { liftoff, pod, persist, restorePods, type PersistedPod, type StorageAdapter } from '../src';
import { deserializeValue, serializeValue } from '../src/persist';

/** Lets every promise that is already settled run what waits for it. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Async storage whose single read stays pending until the test finishes it. */
function createSlowRead(storedValue: string | null) {
  let finishRead: () => void = () => {};
  const written: string[] = [];
  const storage: StorageAdapter = {
    getItem: () =>
      new Promise((resolve) => {
        finishRead = () => resolve(storedValue);
      }),
    setItem: (_key, value) => {
      written.push(value);
    },
  };
  return { storage, written, finishRead: () => finishRead() };
}

describe('persist: the edges', () => {
  afterEach(() => {
    restorePods();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('a storage that answers later', () => {
    it('never lets an older write land after a newer one', async () => {
      let disk: string | undefined;
      let releaseFirstWrite: () => void = () => {};
      const firstWrite = new Promise<void>((resolve) => {
        releaseFirstWrite = resolve;
      });
      const storage: StorageAdapter = {
        getItem: () => disk,
        async setItem(_key, value) {
          if (value === '"older draft"') {
            await firstWrite;
          }
          disk = value;
        },
      };
      const draft$ = pod('', { persist: persist({ key: 'draft', storage }) });

      draft$.set('older draft');
      draft$.set('latest draft');
      releaseFirstWrite();
      await settle();

      expect(disk).toBe('"latest draft"');
    });

    it('writes one value for the changes made while a write was under way', async () => {
      const finishWrites: Array<() => void> = [];
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: (_key, value) => {
          written.push(value);
          return new Promise<void>((resolve) => finishWrites.push(resolve));
        },
      };
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      count$.set(1);
      count$.set(2);
      count$.set(3);
      expect(written).toEqual(['1']);
      finishWrites[0]();
      await settle();

      expect(written).toEqual(['1', '3']);
    });

    it('goes on writing after a write that was rejected', async () => {
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: (_key, value) => {
          written.push(value);
          return value === '1' ? Promise.reject(new Error('quota')) : Promise.resolve();
        },
      };
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      count$.set(1);
      await settle();
      count$.set(2);
      await settle();

      expect(written).toEqual(['1', '2']);
    });

    it('takes a write that returns a bare thenable', async () => {
      const uncaught = vi.fn();
      process.on('uncaughtException', uncaught);
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: () => ({
          then(resolve: () => void) {
            setTimeout(() => resolve(), 0);
          },
        }),
      };
      const value$ = pod('default', { persist: persist({ key: 'settings', storage }) });

      value$.set('edited');
      await settle();
      await settle();
      process.off('uncaughtException', uncaught);

      expect(value$.get()).toBe('edited');
      expect(uncaught).not.toHaveBeenCalled();
    });
  });

  describe('a pod that is reset while its stored value is still loading', () => {
    it('does not load what was stored, and stores what it holds instead', async () => {
      const { storage, written, finishRead } = createSlowRead('{"account":"account A"}');
      const session$ = pod<{ account: string | null }>(
        { account: null },
        { persist: persist({ key: 'session', storage }) },
      );
      const accountsSeen: Array<string | null> = [];
      session$.account.onChange((account) => accountsSeen.push(account));

      restorePods({ only: [session$] });
      finishRead();
      await liftoff(session$.isHydrated);

      expect(session$.account.get()).toBeNull();
      expect(accountsSeen).toEqual([]);
      expect(written).toEqual(['{"account":null}']);
    });

    for (const way of ['restorePods({ only })', '.reset()'] as const) {
      it(`keeps one field reset with ${way}, and loads the fields that were not`, async () => {
        const { storage, written, finishRead } = createSlowRead('{"account":"Ada","locale":"fr"}');
        const workspace$ = pod<{ account: string | null; locale: string }>(
          { account: null, locale: 'en' },
          { persist: persist({ key: 'workspace', storage }) },
        );
        const accountsSeen: Array<string | null> = [];
        workspace$.account.onChange((account) => accountsSeen.push(account));

        if (way === '.reset()') {
          workspace$.account.reset();
        } else {
          restorePods({ only: [workspace$.account] });
        }
        finishRead();
        await liftoff(workspace$.isHydrated);

        expect(workspace$.get()).toEqual({ account: null, locale: 'fr' });
        expect(accountsSeen).not.toContain('Ada');
        expect(JSON.parse(written[written.length - 1])).toEqual({ account: null, locale: 'fr' });
      });
    }

    it('keeps a row that was reset when the stored list is longer than the list it was reset in', async () => {
      const { storage, written, finishRead } = createSlowRead(
        JSON.stringify({
          reviews: [
            { id: 'review-1', status: 'approved', note: 'saved note' },
            { id: 'review-2', status: 'pending', note: '' },
          ],
          theme: 'dark',
        }),
      );
      const workspace$ = pod(
        { reviews: [{ id: 'review-1', status: 'pending', note: '' }], theme: 'light' },
        { persist: persist({ key: 'workspace', storage }) },
      );

      const status$ = workspace$.reviews[0].status;
      status$.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      // The pod that was reset is still the pod of that row, and holds what it was reset to
      expect(workspace$.reviews[0].status).toBe(status$);
      expect(status$.get()).toBe('pending');
      expect(workspace$.get()).toEqual({
        reviews: [
          { id: 'review-1', status: 'pending', note: 'saved note' },
          { id: 'review-2', status: 'pending', note: '' },
        ],
        theme: 'dark',
      });
      const stored = JSON.parse(written[written.length - 1]) as { reviews: unknown[] };
      expect(stored.reviews[0]).toEqual({ id: 'review-1', status: 'pending', note: 'saved note' });
    });

    it('tells a listener of the stored value once, with what was reset already in it', async () => {
      const { storage, finishRead } = createSlowRead('{"account":"Ada","locale":"fr"}');
      const workspace$ = pod<{ account: string | null; locale: string }>(
        { account: null, locale: 'en' },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const valuesSeen: unknown[] = [];
      workspace$.onChange((value) => valuesSeen.push(value));

      workspace$.account.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(valuesSeen).toEqual([{ account: null, locale: 'fr' }]);
    });

    it('leaves a row out that the stored list does not reach: a list gains no row by a reset', async () => {
      const { storage, finishRead } = createSlowRead('{"rows":[{"done":true}]}');
      const board$ = pod(
        { rows: [{ done: false }, { done: false }] },
        { persist: persist({ key: 'board', storage }) },
      );

      board$.rows[1].done.reset();
      finishRead();
      await liftoff(board$.isHydrated);

      expect(board$.rows.get()).toEqual([{ done: true }]);
    });

    it('leaves a whole row out that was reset when the stored list does not reach it', async () => {
      const { storage, finishRead } = createSlowRead('{"rows":[{"done":true}]}');
      const board$ = pod(
        { rows: [{ done: false }, { done: false }] },
        { persist: persist({ key: 'board', storage }) },
      );

      board$.rows[1].reset();
      finishRead();
      await liftoff(board$.isHydrated);

      expect(board$.rows.get()).toEqual([{ done: true }]);
    });

    it('takes what was stored where the parent of a pod that was reset is stored as nothing', async () => {
      const { storage, finishRead } = createSlowRead('{"preferences":null}');
      const workspace$ = pod<{ preferences: { theme: string } | null }>(
        { preferences: { theme: 'light' } },
        { persist: persist({ key: 'workspace', storage }) },
      );

      (workspace$.preferences as unknown as { theme: { reset(): void } }).theme.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.preferences.get()).toBeNull();
    });

    it('keeps a key taken away that was reset to having none', async () => {
      const { storage, written, finishRead } = createSlowRead(
        '{"shipping":{"floor":2,"instruction":"Side entrance"}}',
      );
      const order$ = pod<{ shipping: { floor: number; instruction?: string } }>(
        { shipping: { floor: 1 } },
        { persist: persist({ key: 'order', storage }) },
      );
      order$.shipping.instruction.set('Ring twice');

      order$.shipping.instruction.reset();
      finishRead();
      await liftoff(order$.isHydrated);

      expect(order$.shipping.get()).toEqual({ floor: 2 });
      expect(JSON.parse(written[written.length - 1])).toEqual({ shipping: { floor: 2 } });
    });

    it('loads what was stored for a pod that restorePods({ except }) left out, and nothing else', async () => {
      const { storage, written, finishRead } = createSlowRead(
        '{"account":"Ada","page":"editor","preferences":{"theme":"forest","density":"compact"}}',
      );
      const workspace$ = pod<{
        account: string | null;
        page: string;
        preferences: { theme: string; density: string };
      }>(
        { account: null, page: 'signin', preferences: { theme: 'light', density: 'normal' } },
        { persist: persist({ key: 'workspace', storage }) },
      );

      restorePods({ except: [workspace$.preferences] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({
        account: null,
        page: 'signin',
        preferences: { theme: 'forest', density: 'compact' },
      });
      expect(JSON.parse(written[written.length - 1])).toEqual(workspace$.get());
    });

    it('keeps what a left-out pod holds when nothing was stored for it', async () => {
      const { storage, finishRead } = createSlowRead('{"account":"Ada"}');
      const workspace$ = pod<{ account: string | null; preferences: { theme: string } }>(
        { account: null, preferences: { theme: 'light' } },
        { persist: persist({ key: 'workspace', storage }) },
      );
      workspace$.preferences.theme.set('dark');

      restorePods({ except: [workspace$.preferences] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ account: null, preferences: { theme: 'dark' } });
    });

    it('keeps a field reset that was reset inside a pod the logout left out', async () => {
      const { storage, finishRead } = createSlowRead(
        '{"account":"Ada","preferences":{"theme":"forest","density":"compact"}}',
      );
      const workspace$ = pod<{
        account: string | null;
        preferences: { theme: string; density: string };
      }>(
        { account: null, preferences: { theme: 'light', density: 'normal' } },
        { persist: persist({ key: 'workspace', storage }) },
      );

      restorePods({ except: [workspace$.preferences] });
      workspace$.preferences.theme.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.preferences.get()).toEqual({ theme: 'light', density: 'compact' });
    });

    it('stays signed out when a reset that leaves the session out follows the reset that signed out', async () => {
      const { storage, written, finishRead } = createSlowRead(
        '{"session":{"account":"Ada"},"route":{"panel":"profile"}}',
      );
      const defaults = { session: { account: null as string | null }, route: { panel: 'signin' } };
      const workspace$ = pod(defaults, { persist: persist({ key: 'workspace', storage }) });

      workspace$.reset();
      // A route change clears the rest and keeps the session "as it is": signed out
      restorePods({ except: [workspace$.session] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual(defaults);
      expect(JSON.parse(written[written.length - 1])).toEqual(defaults);
    });

    it('is cleared whole by a bare restorePods() that follows one which left settings out', async () => {
      const { storage, written, finishRead } = createSlowRead(
        '{"account":"Ada","layout":{"theme":"dark"}}',
      );
      const defaults = { account: null as string | null, layout: { theme: 'light' } };
      const workspace$ = pod(defaults, { persist: persist({ key: 'workspace', storage }) });

      restorePods({ except: [workspace$.layout] });
      restorePods();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual(defaults);
      expect(JSON.parse(written[written.length - 1])).toEqual(defaults);
    });

    it('loads for a pod only what every reset so far has left out', async () => {
      const { storage, finishRead } = createSlowRead(
        '{"account":"Ada","layout":{"theme":"dark","density":"compact"}}',
      );
      const workspace$ = pod(
        { account: null as string | null, layout: { theme: 'light', density: 'normal' } },
        { persist: persist({ key: 'workspace', storage }) },
      );

      restorePods({ except: [workspace$.layout] });
      restorePods({ except: [workspace$.layout.theme] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({
        account: null,
        layout: { theme: 'dark', density: 'normal' },
      });
    });

    it('stores a sign-out also when a listener throws as the other fields come in', async () => {
      const reported = vi.fn();
      vi.stubGlobal('reportError', reported);
      const { storage, written, finishRead } = createSlowRead('{"account":"Ada","theme":"night"}');
      const workspace$ = pod(
        { account: null as string | null, theme: 'light' },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const [stopListening] = workspace$.theme.onChange(() => {
        throw new Error('theme plugin could not apply its stylesheet');
      });

      restorePods({ only: [workspace$.account] });
      finishRead();
      await liftoff(workspace$.isHydrated);
      stopListening();

      expect(workspace$.get()).toEqual({ account: null, theme: 'night' });
      expect(reported).toHaveBeenCalledTimes(1);
      expect(JSON.parse(written[written.length - 1])).toEqual({ account: null, theme: 'night' });
    });

    it('is reached by a bare restorePods() although it has not changed yet', async () => {
      const { storage, finishRead } = createSlowRead('{"account":"account A"}');
      const session$ = pod<{ account: string | null }>(
        { account: null },
        { persist: persist({ key: 'session', storage }) },
      );

      restorePods();
      finishRead();
      await liftoff(session$.isHydrated);

      expect(session$.account.get()).toBeNull();
    });

    it('still loads what was stored into a pod that restorePods() leaves out', async () => {
      const { storage, finishRead } = createSlowRead('"dark"');
      const theme$ = pod('light', {
        persist: persist({ key: 'theme', storage }),
        restorable: false,
      });

      restorePods();
      finishRead();
      await liftoff(theme$.isHydrated);

      expect(theme$.get()).toBe('dark');
    });
  });

  describe('a reset while loading, below a parent that holds nothing', () => {
    type Session = { account?: string | null; locale?: string } | null;
    const startingSessions: Array<[string, { session?: Session }]> = [
      ['null', { session: null }],
      ['missing', {}],
    ];

    for (const [described, startingValue] of startingSessions) {
      it(`takes the field of a reset pod out of what was stored when its parent was ${described}`, async () => {
        const { storage, written, finishRead } = createSlowRead(
          '{"sidebar":"collapsed","session":{"account":"Saved account","locale":"fr"}}',
        );
        const workspace$ = pod<{ sidebar: string; session?: Session }>(
          { sidebar: 'expanded', ...startingValue },
          { persist: persist({ key: 'workspace', storage }) },
        );
        const session$ = workspace$.session as unknown as {
          account: { get(): unknown };
          locale: { get(): unknown };
        };

        restorePods({ only: [session$.account as never] });
        finishRead();
        await liftoff(workspace$.isHydrated);

        expect(session$.account.get()).toBeUndefined();
        expect(session$.locale.get()).toBe('fr');
        expect(workspace$.sidebar.get()).toBe('collapsed');
        expect(JSON.parse(written[written.length - 1])).toEqual({
          sidebar: 'collapsed',
          session: { locale: 'fr' },
        });
      });
    }

    it('takes a field two levels below a parent that held nothing out of what was stored', async () => {
      const { storage, written, finishRead } = createSlowRead(
        '{"session":{"account":{"id":"saved-id","name":"Ada"}}}',
      );
      const workspace$ = pod<{ session: { account: { id: string; name: string } } | null }>(
        { session: null },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const account$ = (workspace$.session as unknown as { account: { id: { reset(): void } } })
        .account;

      account$.id.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ session: { account: { name: 'Ada' } } });
      expect(JSON.parse(written[written.length - 1])).toEqual(workspace$.get());
    });

    it('touches no row that the list it was reset in did not reach', async () => {
      const { storage, finishRead } = createSlowRead('{"rows":[{"done":true}]}');
      const board$ = pod<{ rows: Array<{ done: boolean }> }>(
        { rows: [] },
        { persist: persist({ key: 'board', storage }) },
      );

      board$.rows[0].done.reset();
      finishRead();
      await liftoff(board$.isHydrated);

      expect(board$.rows.get()).toEqual([{ done: true }]);
    });

    const startingPreferences: Array<[string, { preferences?: null }]> = [
      ['null', { preferences: null }],
      ['missing', {}],
    ];

    for (const [described, startingValue] of startingPreferences) {
      it(`loads what was stored for a left-out pod whose parent was ${described}, and nothing else`, async () => {
        const { storage, written, finishRead } = createSlowRead(
          '{"account":"Saved account","preferences":{"theme":"forest","density":"compact"}}',
        );
        const workspace$ = pod<{
          account: string | null;
          preferences?: { theme: string; density: string } | null;
        }>(
          { account: null, ...startingValue },
          { persist: persist({ key: 'workspace', storage }) },
        );
        const preferences$ = workspace$.preferences as unknown as {
          theme: { get(): unknown };
          density: { get(): unknown };
        };

        restorePods({ except: [preferences$.theme as never] });
        finishRead();
        await liftoff(workspace$.isHydrated);

        expect(workspace$.account.get()).toBeNull();
        expect(preferences$.theme.get()).toBe('forest');
        expect(preferences$.density.get()).toBeUndefined();
        expect(JSON.parse(written[written.length - 1])).toEqual({
          account: null,
          preferences: { theme: 'forest' },
        });
      });
    }

    it('loads a left-out pod below a parent that held nothing, and keeps its reset sibling out', async () => {
      const { storage, finishRead } = createSlowRead(
        '{"preferences":{"theme":"forest","density":"compact","font":"serif"}}',
      );
      const workspace$ = pod<{
        preferences: { theme: string; density: string; font: string } | null;
      }>({ preferences: null }, { persist: persist({ key: 'workspace', storage }) });
      const preferences$ = workspace$.preferences as unknown as {
        theme: object;
        density: { reset(): void };
      };

      restorePods({ except: [preferences$.theme as never] });
      preferences$.density.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ preferences: { theme: 'forest' } });
    });

    it('loads a left-out pod below a parent that held nothing also after a second reset', async () => {
      const { storage, finishRead } = createSlowRead(
        '{"account":"Ada","preferences":{"theme":"forest","density":"compact"}}',
      );
      const workspace$ = pod<{
        account: string | null;
        preferences: { theme: string; density: string } | null;
      }>({ account: null, preferences: null }, { persist: persist({ key: 'workspace', storage }) });
      const preferences$ = workspace$.preferences as unknown as { theme: object };

      restorePods({ except: [workspace$.preferences] });
      restorePods({ except: [preferences$.theme as never] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ account: null, preferences: { theme: 'forest' } });
    });

    it('keeps what a left-out pod holds when its parent was stored as nothing', async () => {
      const { storage, finishRead } = createSlowRead('{"account":"Ada","preferences":null}');
      const workspace$ = pod<{ account: string | null; preferences: { theme: string } | null }>(
        { account: null, preferences: { theme: 'light' } },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const preferences$ = workspace$.preferences as unknown as { theme: object };

      restorePods({ except: [preferences$.theme as never] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ account: null, preferences: { theme: 'light' } });
    });

    it('makes an object around a left-out pod whose parent was created as a date', async () => {
      const { storage, finishRead } = createSlowRead('{"preferences":{"theme":"forest"}}');
      const workspace$ = pod<{ preferences: Date | { theme: string } }>(
        { preferences: new Date(0) },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const preferences$ = workspace$.preferences as unknown as { theme: object };

      restorePods({ except: [preferences$.theme as never] });
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ preferences: { theme: 'forest' } });
    });

    it('leaves a parent stored as a string as it is for a pod reset below it', async () => {
      const { storage, finishRead } = createSlowRead('{"session":"guest"}');
      const workspace$ = pod<{ session: { account: string | null } | string }>(
        { session: { account: null } },
        { persist: persist({ key: 'workspace', storage }) },
      );
      const session$ = workspace$.session as unknown as { account: { reset(): void } };

      session$.account.reset();
      finishRead();
      await liftoff(workspace$.isHydrated);

      expect(workspace$.get()).toEqual({ session: 'guest' });
    });
  });

  describe('a reset made by a listener as the stored value arrives', () => {
    type Way = 'a listener of the value' | 'reportError()';
    for (const way of ['a listener of the value', 'reportError()'] as Way[]) {
      it(`stores the sign-out made by ${way}`, async () => {
        const { storage, written, finishRead } = createSlowRead(
          '{"account":"expired","preferences":{"theme":"dark"}}',
        );
        const session$ = pod(
          { account: null as string | null, preferences: { theme: 'light' } },
          { persist: persist({ key: 'workspace', storage }) },
        );
        const rejectExpiredAccount = (): void => restorePods({ only: [session$.account] });
        if (way === 'reportError()') {
          vi.stubGlobal('reportError', rejectExpiredAccount);
          session$.account.onChange((account) => {
            if (account === 'expired') {
              throw new Error('Saved account has expired');
            }
          });
        } else {
          session$.account.onChange((account) => {
            if (account === 'expired') {
              rejectExpiredAccount();
            }
          });
        }

        finishRead();
        await liftoff(session$.isHydrated);

        expect(session$.account.get()).toBeNull();
        expect(JSON.parse(written[written.length - 1])).toEqual({
          account: null,
          preferences: { theme: 'dark' },
        });
      });
    }

    it('writes nothing back when no listener changed what was loaded', async () => {
      const { storage, written, finishRead } = createSlowRead('{"account":"Ada"}');
      const session$ = pod(
        { account: null as string | null },
        { persist: persist({ key: 's', storage }) },
      );
      session$.account.onChange(() => {});

      finishRead();
      await liftoff(session$.isHydrated);

      expect(session$.account.get()).toBe('Ada');
      expect(written).toEqual([]);
    });
  });

  describe('a change made by the storage while it is given a value', () => {
    type Session = { account: string | null; preferences: { theme: string } };
    const signedOut: Session = { account: null, preferences: { theme: 'light' } };

    /**
     * A storage whose save, at its first call, signs out an expired account (an app's
     * "save queued" callback). `disk` is what a new pod would load.
     */
    function createExpiringStorage(answersLater: boolean) {
      const saved = { disk: '{"account":"expired","preferences":{"theme":"dark"}}' };
      let finishRead: () => void = () => {};
      let session$: PersistedPod<Session> | undefined;
      let hasChecked = false;
      const storage: StorageAdapter = {
        getItem: () =>
          new Promise((resolve) => {
            finishRead = () => resolve(saved.disk);
          }),
        setItem(_key, value) {
          if (!hasChecked && session$?.account.get() === 'expired') {
            hasChecked = true;
            session$.account.reset();
          }
          if (answersLater) {
            return Promise.resolve().then(() => {
              saved.disk = value;
            });
          }
          saved.disk = value;
          return undefined;
        },
      };
      const createSession = () => {
        session$ = pod(signedOut, { persist: persist({ key: 'workspace', storage }) });
        return session$;
      };
      return { saved, createSession, finishRead: () => finishRead() };
    }

    for (const answersLater of [false, true]) {
      const kind = answersLater ? 'answers later' : 'answers at once';

      it(`stores a sign-out made by the first save, of a storage that ${kind}, as the pod loads`, async () => {
        const { saved, createSession, finishRead } = createExpiringStorage(answersLater);
        const session$ = createSession();
        // (A reset while it loads: the pod stores what it holds as loading ends)
        session$.preferences.theme.reset();

        finishRead();
        await liftoff(session$.isHydrated);
        await settle();

        expect(session$.account.get()).toBeNull();
        expect(JSON.parse(saved.disk)).toEqual(signedOut);
      });

      it(`stores a sign-out made by a save of a storage that ${kind}, after the pod loaded`, async () => {
        const { saved, createSession, finishRead } = createExpiringStorage(answersLater);
        const session$ = createSession();

        finishRead();
        await liftoff(session$.isHydrated);
        session$.preferences.theme.reset();
        await settle();

        expect(session$.account.get()).toBeNull();
        expect(JSON.parse(saved.disk)).toEqual(signedOut);
      });
    }

    it('stores a change made by the save that a write which waited makes, after that save', async () => {
      const finishWrites: Array<() => void> = [];
      let disk = '';
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem(_key, value) {
          if (value === '2') {
            // The save of the write that waited changes the pod once more
            count$.set(3);
          }
          return new Promise<void>((resolve) => {
            finishWrites.push(() => {
              disk = value;
              resolve();
            });
          });
        },
      };
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      count$.set(1);
      count$.set(2);
      finishWrites[0]();
      await settle();
      finishWrites[1]();
      await settle();
      finishWrites[2]?.();
      await settle();

      expect(finishWrites).toHaveLength(3);
      expect(disk).toBe('3');
    });

    it('stores a restorePods() made by a save of a storage that answers at once', () => {
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem(_key, value) {
          written.push(value);
          if (value === '"expired"') {
            restorePods();
          }
        },
      };
      const account$ = pod<string | null>(null, { persist: persist({ key: 'account', storage }) });

      account$.set('expired');

      expect(account$.get()).toBeNull();
      expect(written).toEqual(['"expired"', 'null']);
    });

    it('stores a change that the save of one pod makes to another pod of the same storage', async () => {
      const disk = new Map<string, string>();
      const storage: StorageAdapter = {
        getItem: (key) => Promise.resolve(disk.get(key) ?? null),
        setItem(key, value) {
          if (key === 'theme' && account$.get() === 'expired') {
            account$.reset();
          }
          return Promise.resolve().then(() => {
            disk.set(key, value);
          });
        },
      };
      disk.set('account', '"expired"');
      const account$ = pod<string | null>(null, { persist: persist({ key: 'account', storage }) });
      const theme$ = pod('light', { persist: persist({ key: 'theme', storage }) });
      await liftoff(theme$.isHydrated);

      theme$.set('dark');
      await settle();

      expect(disk.get('account')).toBe('null');
      expect(disk.get('theme')).toBe('"dark"');
    });

    it('stores a change made by a save that threw, and goes on storing', () => {
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem(_key, value) {
          if (value === '1') {
            count$.set(2);
            throw new Error('quota');
          }
          written.push(value);
        },
      };
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      count$.set(1);
      count$.set(3);

      expect(written).toEqual(['2', '3']);
    });

    it('is stopped by the loop guard when a storage that answers at once changes the pod at every save', () => {
      let saves = 0;
      let changesAtEverySave = true;
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem() {
          saves += 1;
          if (changesAtEverySave) {
            count$.set(count$.peek() + 1);
          }
        },
      };
      const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

      expect(() => count$.set(1)).toThrow('a satellite keeps updating a pod it reads');
      changesAtEverySave = false;
      expect(saves).toBeLessThan(200);
    });

    it('writes nothing for a value JSON cannot hold, and stores the next change', async () => {
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: (_key, value) => {
          written.push(value);
          return Promise.resolve();
        },
      };
      const value$ = pod<unknown>(0, { persist: persist({ key: 'value', storage }) });
      const loop: { self?: unknown } = {};
      loop.self = loop;

      value$.set(loop);
      value$.set(1);
      await settle();

      expect(written).toEqual(['1']);
    });

    it('writes nothing more when the pod is set back to the value a write under way stores', async () => {
      const written: string[] = [];
      const storage: StorageAdapter = {
        getItem: () => null,
        setItem: (_key, value) => {
          written.push(value);
          return Promise.resolve();
        },
      };
      const draft = { text: 'kept' };
      const draft$ = pod({ text: '' }, { persist: persist({ key: 'draft', storage }) });

      draft$.set(draft);
      draft$.set({ text: 'typed' });
      draft$.set(draft);
      await settle();

      expect(written).toEqual(['{"text":"kept"}']);
    });
  });

  describe('a pod that is held for a row while the stored list loads', () => {
    it('is the pod of the stored row at that position when the stored list is longer', async () => {
      const { storage, finishRead } = createSlowRead(
        '{"rows":[{"title":"Stored first"},{"title":"Stored second"}]}',
      );
      const board$ = pod(
        { rows: [{ title: 'Default' }] },
        { persist: persist({ key: 'board', storage }) },
      );
      const firstTitle$ = board$.rows[0].title;
      const titlesSeen: string[] = [];
      firstTitle$.onChange((title) => titlesSeen.push(title));

      finishRead();
      await liftoff(board$.isHydrated);

      expect(board$.rows[0].title).toBe(firstTitle$);
      expect(titlesSeen).toEqual(['Stored first']);
      firstTitle$.set('Edited');
      expect(board$.rows.get()).toEqual([{ title: 'Edited' }, { title: 'Stored second' }]);
    });

    it('is let go of when the stored list is shorter than its position', async () => {
      const { storage, finishRead } = createSlowRead('{"rows":[{"title":"Stored first"}]}');
      const board$ = pod(
        { rows: [{ title: 'Default first' }, { title: 'Default second' }] },
        { persist: persist({ key: 'board', storage }) },
      );
      const firstTitle$ = board$.rows[0].title;
      const second$ = board$.rows[1];

      finishRead();
      await liftoff(board$.isHydrated);

      expect(firstTitle$.get()).toBe('Stored first');
      expect(second$.peek()).toBeUndefined();
      expect(board$.rows.length.get()).toBe(1);
    });

    it('follows its item again in a write that a listener makes as the stored value arrives', async () => {
      const { storage, finishRead } = createSlowRead('{"rows":[{"id":"a"},{"id":"b"},{"id":"c"}]}');
      const board$ = pod(
        { rows: [{ id: 'default' }] },
        { persist: persist({ key: 'board', storage }) },
      );
      let third$: { peek(): unknown } | undefined;
      board$.rows.onChange((rows) => {
        if (rows.length === 3) {
          third$ = board$.rows[2];
          board$.rows.remove((row) => row.id === 'a');
        }
      });

      finishRead();
      await liftoff(board$.isHydrated);

      // The row moved up, and its pod with it: by position it would have lost its row
      expect(board$.rows[1]).toBe(third$);
      expect(third$?.peek()).toEqual({ id: 'c' });
    });
  });

  describe('listeners while a stored value arrives', () => {
    it('stores a write made by whoever waited for the pod to be loaded', async () => {
      const { storage, written, finishRead } = createSlowRead('{"text":"stored draft"}');
      const state$ = pod({ text: '' }, { persist: persist({ key: 'draft', storage }) });
      state$.isHydrated.onChange((isLoaded) => {
        if (isLoaded) {
          state$.text.set('migrated draft');
        }
      });

      finishRead();
      await liftoff(state$.isHydrated);

      expect(state$.text.get()).toBe('migrated draft');
      expect(written).toEqual(['{"text":"migrated draft"}']);
    });

    for (const listensTo of ['the value', 'isHydrated'] as const) {
      it(`finishes loading, and goes on storing, when a listener of ${listensTo} throws`, async () => {
        const reported = vi.fn();
        vi.stubGlobal('reportError', reported);
        const { storage, written, finishRead } = createSlowRead('{"text":"saved"}');
        const draft$ = pod({ text: '' }, { persist: persist({ key: 'draft', storage }) });
        const watched$ = listensTo === 'the value' ? draft$.text : draft$.isHydrated;
        const [stopListening] = watched$.onChange(() => {
          throw new Error('Editor observer failed');
        });

        finishRead();
        await settle();
        stopListening();
        draft$.text.set('valid later edit');

        expect(draft$.isHydrated.get()).toBe(true);
        expect(draft$.text.get()).toBe('valid later edit');
        expect(written).toEqual(['{"text":"valid later edit"}']);
        expect(reported).toHaveBeenCalledTimes(1);
        expect((reported.mock.calls[0][0] as Error).message).toBe('Editor observer failed');
      });
    }

    it('reports the error on the console where there is no reportError()', async () => {
      vi.stubGlobal('reportError', undefined);
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { storage, finishRead } = createSlowRead('"saved"');
      const draft$ = pod('', { persist: persist({ key: 'draft', storage }) });
      const [stopListening] = draft$.onChange(() => {
        throw new Error('Editor observer failed');
      });

      finishRead();
      await settle();
      stopListening();

      expect(logged).toHaveBeenCalledTimes(1);
      expect(draft$.isHydrated.get()).toBe(true);
    });
  });

  describe('a storage that cannot be reached', () => {
    it('keeps the pod in memory when the storage option is a getter that throws', () => {
      const createPod = () =>
        pod('editor', {
          persist: persist({
            key: 'draft',
            get storage(): StorageAdapter {
              throw new Error('Storage is unavailable in this sandbox');
            },
          }),
        });

      expect(createPod).not.toThrow();
      expect(createPod().isHydrated.get()).toBe(true);
    });

    it('treats a read whose promise cannot be waited for as nothing stored', async () => {
      const read = Promise.resolve('"stored"');
      Object.defineProperty(read, 'then', {
        get() {
          throw new Error('Storage API is closed');
        },
      });
      const storage: StorageAdapter = { getItem: () => read, setItem() {} };

      const value$ = pod('default', { persist: persist({ key: 'settings', storage }) });
      await settle();

      expect(value$.isHydrated.get()).toBe(true);
      expect(value$.get()).toBe('default');
    });
  });

  describe('isHydrated', () => {
    it('is not reset by restorePods({ only }), and has nothing to write it with', async () => {
      const storage: StorageAdapter = { getItem: () => '{"theme":"dark"}', setItem() {} };
      const settings$ = pod({ theme: 'light' }, { persist: persist({ key: 'settings', storage }) });
      await liftoff(settings$.isHydrated);

      restorePods({ only: [settings$.isHydrated] });

      expect(settings$.isHydrated.get()).toBe(true);
      expect((settings$.isHydrated as unknown as { set?: unknown }).set).toBeUndefined();
      expect(settings$.theme.get()).toBe('dark');
    });
  });

  describe('what is stored', () => {
    it('lets a field that holds undefined keep its default, also in an object with a __type', () => {
      for (const defaults of [{ theme: 'light' }, { __type: 'DisplayOptions', theme: 'light' }]) {
        let disk: string | undefined;
        const storage: StorageAdapter = {
          getItem: () => disk,
          setItem: (_key, value) => {
            disk = value;
          },
        };
        const open = () =>
          pod<Record<string, unknown>>(defaults, { persist: persist({ key: 's', storage }) });
        const settings$ = open();
        settings$.theme.set('dark');
        settings$.theme.set(undefined);

        expect(open().theme.get()).toBe('light');
      }
    });

    it('keeps the fields of an object whose toJSON() returns a __type of its own', () => {
      class Policy {
        toJSON() {
          return { __type: 'Set', value: ['editor'], rule: 'inherit' };
        }
      }
      const stored = serializeValue({ theme: 'dark', policy: new Policy() });

      expect(deserializeValue(stored)).toEqual({
        theme: 'dark',
        policy: { __type: 'Set', value: ['editor'], rule: 'inherit' },
      });
    });

    it('leaves data alone that merely looks like a tag: a __type next to other fields', () => {
      const legacy = JSON.stringify({
        policy: { __type: 'Map', value: { limit: 50 }, scope: 'team' },
      });

      expect(deserializeValue(legacy)).toEqual({
        policy: { __type: 'Map', value: { limit: 50 }, scope: 'team' },
      });
    });

    it('leaves a record alone that has a __type and one other field which is not `value`', () => {
      const legacy = JSON.stringify({ view: { __type: 'Map', label: 'Warehouse pickups' } });

      expect(deserializeValue(legacy)).toEqual({
        view: { __type: 'Map', label: 'Warehouse pickups' },
      });
    });

    it('leaves a record alone whose `value` is not what this package stores under that tag', () => {
      const records = [
        { __type: 'Map', value: 'north' },
        { __type: 'Map', value: [1, 2] },
        { __type: 'Set', value: { size: 2 } },
        { __type: 'Date', value: 12 },
        { __type: 'BigInt', value: 'many' },
        { __type: 'Object', value: 'plain' },
      ];

      expect(deserializeValue(JSON.stringify(records))).toEqual(records);
    });

    for (const name of ['Warehouse inventory', 'Object', 'Array']) {
      it(`stores a Map that calls itself ${name} (Symbol.toStringTag) as the Map it is`, () => {
        const inventory = new Map([['bolts', 12]]);
        Object.defineProperty(inventory, Symbol.toStringTag, { value: name });

        const restored = deserializeValue(serializeValue({ inventory })) as {
          inventory: Map<string, number>;
        };

        expect(restored.inventory).toBeInstanceOf(Map);
        expect(restored.inventory.get('bolts')).toBe(12);
      });
    }

    it('loads an object with a __type as the build of 2026-11-27 stored it', () => {
      const stored =
        '{"prefs":{"__type":"Object","value":[["__type","BoardLayout"],["columns",["dueDate"]],["theme","forest"]]}}';

      expect(deserializeValue(stored)).toEqual({
        prefs: { __type: 'BoardLayout', columns: ['dueDate'], theme: 'forest' },
      });
    });

    it('leaves a record alone whose text is not what this package writes for a Date or a BigInt', () => {
      const records = [
        { __type: 'Date', value: 'next-billing-period' },
        { __type: 'Date', value: '2026-11-28' },
        { __type: 'BigInt', value: '0012' },
        { __type: 'BigInt', value: '' },
        { __type: 'Object', value: [] },
        { __type: 'Object', value: ['BoardLayout', 'fields'] },
      ];

      expect(deserializeValue(JSON.stringify(records))).toEqual(records);
    });

    it('still makes an invalid Date and a negative BigInt again from what it wrote for them', () => {
      const restored = deserializeValue(
        serializeValue({ never: new Date(Number.NaN), debt: -12n, when: new Date(5) }),
      ) as { never: Date; debt: bigint; when: Date };

      expect(Number.isNaN(restored.never.getTime())).toBe(true);
      expect(restored.debt).toBe(-12n);
      expect(restored.when.getTime()).toBe(5);
    });

    it('stores a plain object that calls itself a Map as the object it is', () => {
      const impostor = { [Symbol.toStringTag]: 'Map', label: 'not a map' };

      expect(deserializeValue(serializeValue({ impostor }))).toEqual({
        impostor: { label: 'not a map' },
      });
    });

    it('stores a Map, a Set, a Date and a BigInt that come from another realm as what they are', () => {
      const foreign = runInNewContext(`({
        roles: new Set(['editor']),
        votes: new Map([['draft', 1]]),
        lastSeen: new Date(0),
        revision: 2n,
      })`) as Record<string, unknown>;

      const restored = deserializeValue(serializeValue({ ...foreign }));

      expect(restored).toEqual({
        roles: new Set(['editor']),
        votes: new Map([['draft', 1]]),
        lastSeen: new Date(0),
        revision: 2n,
      });
    });
  });
});
