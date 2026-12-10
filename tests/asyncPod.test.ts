import { describe, it, expect, vi, afterEach } from 'vitest';
import { satellite, liftoff, restorePods } from '../src';
import { asyncPod } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import type { InstrumentationEvent } from '../src/types';

interface User {
  id: string;
  profile: { name: string };
}

interface Deferred<Value> {
  promise: Promise<Value>;
  resolve: (value: Value) => void;
  reject: (reason: unknown) => void;
}

function createDeferred<Value>(): Deferred<Value> {
  let resolve: (value: Value) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/** A fetcher whose every call stays pending until the test settles it by user id. */
function createControlledFetcher() {
  const pendingRequests = new Map<string, Deferred<User>>();
  const fetchUser = vi.fn((userId: string): Promise<User> => {
    const deferred = createDeferred<User>();
    pendingRequests.set(userId, deferred);
    return deferred.promise;
  });
  return {
    fetchUser,
    resolveUser: (userId: string) =>
      pendingRequests.get(userId)?.resolve({ id: userId, profile: { name: `Name of ${userId}` } }),
    rejectUser: (userId: string, reason: unknown) => pendingRequests.get(userId)?.reject(reason),
  };
}

/** Lets pending promise callbacks (and any unhandled-rejection reports) run. */
function waitForPendingCallbacks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function recordInstrumentationEvents(): InstrumentationEvent[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => {
    events.push(event);
  });
  return events;
}

describe('asyncPod()', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('initial state', () => {
    it('stays idle without initialArgs', () => {
      const { fetchUser } = createControlledFetcher();

      const userPod$ = asyncPod(fetchUser);

      expect(fetchUser).not.toHaveBeenCalled();
      expect(userPod$.data.get()).toBeUndefined();
      expect(userPod$.error.get()).toBeUndefined();
      expect(userPod$.isLoading.get()).toBe(false);
      expect(userPod$.isReady.get()).toBe(false);
    });

    it('starts fetching immediately with initialArgs', () => {
      const { fetchUser } = createControlledFetcher();

      const userPod$ = asyncPod(fetchUser, { initialArgs: ['user-1'] });

      expect(fetchUser).toHaveBeenCalledWith('user-1');
      expect(userPod$.isLoading.get()).toBe(true);
    });

    it('exposes initialData before the first fetch resolves', () => {
      const { fetchUser } = createControlledFetcher();
      const placeholder: User = { id: 'guest', profile: { name: 'Guest' } };

      const userPod$ = asyncPod(fetchUser, { initialData: placeholder });

      expect(userPod$.data.get()).toBe(placeholder);
      expect(userPod$.isReady.get()).toBe(false);
    });
  });

  describe('lifecycle', () => {
    it('goes from loading to ready when the fetch resolves', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);

      const request = userPod$.fetch('user-1');
      expect(userPod$.isLoading.get()).toBe(true);

      resolveUser('user-1');
      await request;

      expect(userPod$.isLoading.get()).toBe(false);
      expect(userPod$.isReady.get()).toBe(true);
      expect(userPod$.data.get()).toEqual({ id: 'user-1', profile: { name: 'Name of user-1' } });
    });

    it('exposes child pods of the fetched data', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);

      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      expect(userPod$.data.profile.name.get()).toBe('Name of user-1');
    });

    it('resolves liftoff(isReady) once the first fetch succeeds', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser, { initialArgs: ['user-1'] });

      const readyPromise = liftoff(userPod$.isReady);
      resolveUser('user-1');

      await expect(readyPromise).resolves.toBe(true);
      expect(userPod$.data.get()?.id).toBe('user-1');
    });

    it('records a rejection as the error and keeps the previous data', async () => {
      const { fetchUser, resolveUser, rejectUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const firstRequest = userPod$.fetch('user-1');
      resolveUser('user-1');
      await firstRequest;
      const loadedUser = userPod$.data.get();
      const failure = new Error('Network down');

      const failingRequest = userPod$.fetch('user-2');
      rejectUser('user-2', failure);

      await expect(failingRequest).resolves.toBeUndefined();
      expect(userPod$.error.get()).toBe(failure);
      expect(userPod$.isLoading.get()).toBe(false);
      expect(userPod$.isReady.get()).toBe(true);
      expect(userPod$.data.get()).toBe(loadedUser);
    });

    it('does not report an unhandled rejection when a fetch fails', async () => {
      const { fetchUser, rejectUser } = createControlledFetcher();
      const unhandledRejection = vi.fn();
      process.on('unhandledRejection', unhandledRejection);
      const userPod$ = asyncPod(fetchUser, { initialArgs: ['user-1'] });

      rejectUser('user-1', new Error('Network down'));
      await waitForPendingCallbacks();
      process.off('unhandledRejection', unhandledRejection);

      expect(unhandledRejection).not.toHaveBeenCalled();
      expect(userPod$.isReady.get()).toBe(false);
    });

    it('clears the error when a later fetch succeeds', async () => {
      const { fetchUser, resolveUser, rejectUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const failingRequest = userPod$.fetch('user-1');
      rejectUser('user-1', new Error('Network down'));
      await failingRequest;

      const retry = userPod$.fetch('user-1');
      resolveUser('user-1');
      await retry;

      expect(userPod$.error.get()).toBeUndefined();
      expect(userPod$.isReady.get()).toBe(true);
    });

    it('treats a fetcher that throws synchronously as a rejection', async () => {
      const failure = new Error('Invalid id');
      const userPod$ = asyncPod((_userId: string): Promise<User> => {
        throw failure;
      });

      await expect(userPod$.fetch('bad id')).resolves.toBeUndefined();

      expect(userPod$.error.get()).toBe(failure);
      expect(userPod$.isLoading.get()).toBe(false);
    });

    it('returns to the idle initial state on restorePods()', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      restorePods();

      expect(userPod$.data.get()).toBeUndefined();
      expect(userPod$.isLoading.get()).toBe(false);
      expect(userPod$.isReady.get()).toBe(false);
    });

    it('exposes all four fields as one read-only state pod', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const observedLoadingFlags: boolean[] = [];
      satellite(() => {
        observedLoadingFlags.push(userPod$.state.get().isLoading);
      });

      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      expect(userPod$.state.get()).toEqual({
        data: { id: 'user-1', profile: { name: 'Name of user-1' } },
        error: undefined,
        isLoading: false,
        isReady: true,
      });
      expect(observedLoadingFlags).toEqual([false, true, false]);
      expect((userPod$.state as { set?: unknown }).set).toBeUndefined();
    });

    it('has no write methods on any of its pods, and says so when one is assigned to', () => {
      const { fetchUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const pods = [
        userPod$.state,
        userPod$.data,
        userPod$.error,
        userPod$.isLoading,
        userPod$.isReady,
      ];

      for (const pod$ of pods) {
        const untyped = pod$ as unknown as Record<string, unknown>;
        for (const method of ['set', 'restore', 'reset', 'hydrate', 'readonly']) {
          expect(untyped[method], method).toBeUndefined();
        }
      }
      expect(() => {
        (userPod$.state as unknown as { isLoading: boolean }).isLoading = true;
      }).toThrow('Rocket State: this pod is read-only');
    });

    it('is kept by restorePods({ except: [asyncPod.state] })', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      restorePods({ except: [userPod$.state] });

      expect(userPod$.isReady.get()).toBe(true);
      expect(userPod$.data.get()?.id).toBe('user-1');
    });

    it('is reset by restorePods({ only: [asyncPod.state] })', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      restorePods({ only: [userPod$.state] });

      expect(userPod$.isReady.get()).toBe(false);
      expect(userPod$.data.get()).toBeUndefined();
    });
  });

  describe('race-condition guard', () => {
    it('discards a stale response that resolves after a newer one', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);

      const staleRequest = userPod$.fetch('user-1');
      const latestRequest = userPod$.fetch('user-2');
      resolveUser('user-2');
      await latestRequest;
      resolveUser('user-1');
      await staleRequest;

      expect(userPod$.data.get()?.id).toBe('user-2');
    });

    it('discards a stale rejection', async () => {
      const { fetchUser, resolveUser, rejectUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);

      const staleRequest = userPod$.fetch('user-1');
      const latestRequest = userPod$.fetch('user-2');
      resolveUser('user-2');
      await latestRequest;
      rejectUser('user-1', new Error('Too late'));

      await expect(staleRequest).resolves.toBeUndefined();
      expect(userPod$.error.get()).toBeUndefined();
      expect(userPod$.data.get()?.id).toBe('user-2');
    });

    it('keeps isLoading true until the latest request settles', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);

      const staleRequest = userPod$.fetch('user-1');
      const latestRequest = userPod$.fetch('user-2');
      resolveUser('user-1');
      await staleRequest;
      expect(userPod$.isLoading.get()).toBe(true);
      expect(userPod$.data.get()).toBeUndefined();

      resolveUser('user-2');
      await latestRequest;
      expect(userPod$.isLoading.get()).toBe(false);
    });
  });

  describe('notifications', () => {
    it('runs a satellite reading data and isLoading once per settle', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser);
      const observedStates: string[] = [];
      satellite(() => {
        observedStates.push(`${String(userPod$.data.get()?.id)}:${userPod$.isLoading.get()}`);
      });

      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      expect(observedStates).toEqual(['undefined:false', 'undefined:true', 'user-1:false']);
    });

    it('does not wake an isLoading reader when a refetch starts while already loading', () => {
      const { fetchUser } = createControlledFetcher();
      const userPod$ = asyncPod(fetchUser, { initialArgs: ['user-1'] });
      const loadingReader = vi.fn();
      satellite(() => loadingReader(userPod$.isLoading.get()));

      void userPod$.fetch('user-2');

      expect(loadingReader).toHaveBeenCalledTimes(1);
    });
  });

  describe('DevTools reporting', () => {
    it('emits an asyncPod event with the state, the status and the arguments each time it is committed', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const events = recordInstrumentationEvents();
      const userPod$ = asyncPod(fetchUser, { identify: 'User' });

      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      expect(events).toEqual([
        {
          source: 'asyncPod',
          identify: 'User',
          value: { data: undefined, error: undefined, isLoading: true, isReady: false },
          action: { status: 'loading', args: ['user-1'] },
        },
        {
          source: 'asyncPod',
          identify: 'User',
          value: {
            data: { id: 'user-1', profile: { name: 'Name of user-1' } },
            error: undefined,
            isLoading: false,
            isReady: true,
          },
          action: { status: 'success', args: ['user-1'] },
        },
      ]);
    });

    it('emits an asyncPod event when a fetch fails', async () => {
      const { fetchUser, rejectUser } = createControlledFetcher();
      const events = recordInstrumentationEvents();
      const userPod$ = asyncPod(fetchUser, { identify: 'User' });
      const failure = new Error('Network down');

      const request = userPod$.fetch('user-1');
      rejectUser('user-1', failure);
      await request;

      const lastEvent = events[events.length - 1];
      expect(lastEvent.value).toEqual({
        data: undefined,
        error: failure,
        isLoading: false,
        isReady: false,
      });
      expect(lastEvent.action).toEqual({ status: 'error', args: ['user-1'] });
    });

    it('emits nothing without identify', async () => {
      const { fetchUser, resolveUser } = createControlledFetcher();
      const events = recordInstrumentationEvents();
      const userPod$ = asyncPod(fetchUser);

      const request = userPod$.fetch('user-1');
      resolveUser('user-1');
      await request;

      expect(events).toEqual([]);
    });
  });
});
