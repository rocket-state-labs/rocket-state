import { describe, it, expect, vi, afterEach } from 'vitest';
import { restorePods, type InstrumentationEvent } from '../src';
import { asyncPod, onCancel, type CancelReason } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

interface PendingCall {
  args: unknown[];
  resolve: (value: string) => void;
  reject: (reason: unknown) => void;
  /** Every reason this call's cancel function was given. */
  cancelReasons: CancelReason[];
}

/** A fetcher of posts `(userId, page)` whose calls stay pending until the test settles them. */
function createPostsFetcher(options: { registersCancel: boolean } = { registersCancel: true }) {
  const calls: PendingCall[] = [];
  const fetchPosts = (userId?: string, page?: number): Promise<string> =>
    new Promise<string>((resolve, reject) => {
      const call: PendingCall = { args: [userId, page], resolve, reject, cancelReasons: [] };
      if (options.registersCancel) {
        onCancel((reason) => call.cancelReasons.push(reason));
      }
      calls.push(call);
    });
  return { fetchPosts, calls };
}

function trueFlags(reason: CancelReason): string[] {
  return Object.entries(reason)
    .filter(([, isSet]) => isSet)
    .map(([name]) => name);
}

/** Lets promise callbacks that are already queued run. */
function waitForPendingCallbacks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('asyncPod(): requests', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('remembered arguments', () => {
    it('starts with initialArgs and repeats them on refetch()', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.refetch();

      expect(calls.map((call) => call.args)).toEqual([
        ['ada', 1],
        ['ada', 1],
      ]);
    });

    it('does not fetch on creation without initialArgs', () => {
      const { fetchPosts, calls } = createPostsFetcher();

      asyncPod(fetchPosts);

      expect(calls).toEqual([]);
    });

    it('remembers the arguments of fetch() for the next refetch()', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);

      void posts$.fetch('ada', 1);
      void posts$.refetch();

      expect(calls.map((call) => call.args)).toEqual([
        ['ada', 1],
        ['ada', 1],
      ]);
    });

    it('keeps the remembered value for an argument left out at the end', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.fetch('grace');

      expect(calls[1].args).toEqual(['grace', 1]);
    });

    it('keeps the remembered value for an argument given as undefined', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.fetch(undefined, 2);

      expect(calls[1].args).toEqual(['ada', 2]);
    });

    it('builds the arguments up over several fetch() calls', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);

      void posts$.fetch('ada');
      void posts$.fetch(undefined, 3);
      void posts$.refetch();

      expect(calls.map((call) => call.args)).toEqual([
        ['ada', undefined],
        ['ada', 3],
        ['ada', 3],
      ]);
    });

    it('rewrites the remembered arguments while a request is still in flight', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.fetch('grace', 2);
      void posts$.refetch();

      expect(calls[2].args).toEqual(['grace', 2]);
    });

    it('calls the fetcher with no arguments when refetch() has nothing remembered', () => {
      const fetchEverything = vi.fn((...args: unknown[]) => Promise.resolve(args.length));
      const everything$ = asyncPod(fetchEverything);

      void everything$.refetch();

      expect(fetchEverything).toHaveBeenCalledWith();
    });

    it('never changes the initialArgs array it was given', () => {
      const { fetchPosts } = createPostsFetcher();
      const initialArgs: [string, number] = ['ada', 1];
      const posts$ = asyncPod(fetchPosts, { initialArgs });

      void posts$.fetch('grace', 2);

      expect(initialArgs).toEqual(['ada', 1]);
    });
  });

  describe('cancel()', () => {
    it('stops loading and keeps data and error', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const firstRequest = posts$.fetch('ada', 1);
      calls[0].resolve('first page');
      await firstRequest;
      void posts$.fetch('ada', 2);

      posts$.cancel();

      expect(posts$.state.get()).toEqual({
        data: 'first page',
        error: undefined,
        isLoading: false,
        isReady: true,
      });
    });

    it('discards the response of the cancelled request', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      posts$.cancel();
      calls[0].resolve('too late');
      await waitForPendingCallbacks();

      expect(posts$.data.get()).toBeUndefined();
      expect(posts$.isReady.get()).toBe(false);
    });

    it('resolves the promise of the cancelled request', async () => {
      const { fetchPosts } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const request = posts$.fetch('ada', 1);

      posts$.cancel();

      await expect(request).resolves.toBeUndefined();
    });

    it('does nothing when no request is in flight', () => {
      const { fetchPosts } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const stateBefore = posts$.state.get();

      posts$.cancel();

      expect(posts$.state.get()).toBe(stateBefore);
    });

    it('keeps the remembered arguments, so refetch() starts the same request again', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 4);
      posts$.cancel();

      void posts$.refetch();

      expect(calls[1].args).toEqual(['ada', 4]);
      expect(posts$.isLoading.get()).toBe(true);
    });
  });

  describe('onCancel()', () => {
    it('tells a replaced request that it was replaced', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      void posts$.fetch('ada', 2);

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['replaced']]);
      expect(calls[1].cancelReasons).toEqual([]);
    });

    it('tells a request replaced by refetch() that it was replaced', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.refetch();

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['replaced']]);
    });

    it('tells a cancelled request that it was cancelled', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      posts$.cancel();

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['cancelled']]);
    });

    it('tells a request in flight that the pod was reset', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      restorePods();

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['reset']]);
    });

    it('hands over shared, frozen reason objects with exactly one flag set', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);
      void posts$.fetch('ada', 2);
      void posts$.fetch('ada', 3);
      posts$.cancel();

      const [firstReplaced] = calls[0].cancelReasons;
      const [secondReplaced] = calls[1].cancelReasons;
      const [cancelled] = calls[2].cancelReasons;
      expect(firstReplaced).toBe(secondReplaced);
      expect(Object.isFrozen(firstReplaced)).toBe(true);
      expect(Object.keys(firstReplaced)).toEqual(['replaced', 'cancelled', 'reset', 'unmounted']);
      expect(trueFlags(cancelled)).toEqual(['cancelled']);
    });

    it('never calls the cancel function of a request that settled', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const request = posts$.fetch('ada', 1);
      calls[0].resolve('first page');
      await request;

      void posts$.fetch('ada', 2);
      posts$.cancel();
      restorePods();

      expect(calls[0].cancelReasons).toEqual([]);
    });

    it('never calls the cancel function of a request that failed', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const request = posts$.fetch('ada', 1);
      calls[0].reject(new Error('offline'));
      await request;

      posts$.cancel();

      expect(calls[0].cancelReasons).toEqual([]);
    });

    it('calls a cancel function at most once', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      posts$.cancel();
      posts$.cancel();
      restorePods();

      expect(calls[0].cancelReasons).toHaveLength(1);
    });

    it('calls every function a fetcher registered', () => {
      const firstCancel = vi.fn();
      const secondCancel = vi.fn();
      const posts$ = asyncPod(() => {
        onCancel(firstCancel);
        onCancel(secondCancel);
        return new Promise<string>(() => {});
      });
      void posts$.refetch();

      posts$.cancel();

      expect(firstCancel).toHaveBeenCalledTimes(1);
      expect(secondCancel).toHaveBeenCalledTimes(1);
    });

    it('calls the remaining functions when one throws, then rethrows the first error', () => {
      const secondCancel = vi.fn();
      const posts$ = asyncPod(() => {
        onCancel(() => {
          throw new Error('abort failed');
        });
        onCancel(secondCancel);
        return new Promise<string>(() => {});
      });
      void posts$.refetch();

      expect(() => posts$.cancel()).toThrow('abort failed');
      expect(secondCancel).toHaveBeenCalledTimes(1);
    });

    it('still starts the newer request when cancelling the replaced one throws', () => {
      let callCount = 0;
      const posts$ = asyncPod(() => {
        callCount += 1;
        const isFirstCall = callCount === 1;
        onCancel(() => {
          if (isFirstCall) {
            throw new Error('abort failed');
          }
        });
        return new Promise<string>(() => {});
      });
      void posts$.refetch();

      expect(() => posts$.refetch()).toThrow('abort failed');

      expect(callCount).toBe(2);
      expect(posts$.isLoading.get()).toBe(true);
    });

    it('works inside an async fetcher, before its first await', async () => {
      const cancelReasons: CancelReason[] = [];
      const posts$ = asyncPod(async (userId: string) => {
        onCancel((reason) => cancelReasons.push(reason));
        await Promise.resolve();
        return `posts of ${userId}`;
      });
      void posts$.fetch('ada');

      posts$.cancel();

      expect(cancelReasons.map(trueFlags)).toEqual([['cancelled']]);
    });

    it('throws when called outside a fetcher', () => {
      expect(() => onCancel(() => {})).toThrow(
        'Rocket State: call onCancel() in a fetcher, before its first await',
      );
    });

    it('throws when called after the first await, and reports it as the error', async () => {
      const posts$ = asyncPod(async () => {
        await Promise.resolve();
        onCancel(() => {});
        return 'never';
      });

      await posts$.refetch();

      expect(posts$.error.get()).toEqual(
        new Error('Rocket State: call onCancel() in a fetcher, before its first await'),
      );
    });

    it('belongs to the fetcher being called, even when that fetcher starts another pod', () => {
      const innerCancel = vi.fn();
      const outerCancel = vi.fn();
      const inner$ = asyncPod(() => {
        onCancel(innerCancel);
        return new Promise<string>(() => {});
      });
      const outer$ = asyncPod(() => {
        void inner$.refetch();
        onCancel(outerCancel);
        return new Promise<string>(() => {});
      });
      void outer$.refetch();

      outer$.cancel();

      expect(outerCancel).toHaveBeenCalledTimes(1);
      expect(innerCancel).not.toHaveBeenCalled();
    });

    it('leaves a fetcher that throws synchronously with no way to register later', async () => {
      const posts$ = asyncPod(() => {
        throw new Error('bad arguments');
      });

      await posts$.refetch();

      expect(() => onCancel(() => {})).toThrow('Rocket State: call onCancel()');
    });
  });

  describe('guarantees', () => {
    it('never puts the rejection of a cancelled request into error', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      posts$.cancel();
      calls[0].reject(new Error('AbortError'));
      await waitForPendingCallbacks();

      expect(posts$.error.get()).toBeUndefined();
    });

    it('never puts the rejection of a replaced request into error', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);
      const latestRequest = posts$.fetch('ada', 2);

      calls[0].reject(new Error('AbortError'));
      calls[1].resolve('second page');
      await latestRequest;

      expect(posts$.error.get()).toBeUndefined();
      expect(posts$.data.get()).toBe('second page');
    });

    it('resolves the promise of a replaced request as soon as it is replaced', async () => {
      const { fetchPosts } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const replacedRequest = posts$.fetch('ada', 1);

      void posts$.fetch('ada', 2);

      await expect(replacedRequest).resolves.toBeUndefined();
    });

    it('behaves the same for a fetcher that never calls onCancel()', async () => {
      const { fetchPosts, calls } = createPostsFetcher({ registersCancel: false });
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);
      const latestRequest = posts$.fetch('ada', 2);
      calls[0].resolve('first page');
      calls[1].resolve('second page');
      await latestRequest;

      expect(posts$.data.get()).toBe('second page');
      expect(() => posts$.cancel()).not.toThrow();
    });
  });

  describe('a reset through restorePods()', () => {
    it('puts the remembered arguments back to initialArgs', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });
      void posts$.fetch('grace', 7);

      restorePods();
      void posts$.refetch();

      expect(calls[calls.length - 1].args).toEqual(['ada', 1]);
    });

    it('forgets the arguments of a pod created without initialArgs', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('grace', 7);

      restorePods();
      void posts$.refetch();

      expect(calls[calls.length - 1].args).toEqual([undefined, undefined]);
    });

    it('does not start a new fetch', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      restorePods();

      expect(calls).toHaveLength(1);
      expect(posts$.isLoading.get()).toBe(false);
    });

    it('discards the response of the request that was in flight', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const request = posts$.fetch('ada', 1);

      restorePods();
      calls[0].resolve('too late');
      await request;
      await waitForPendingCallbacks();

      expect(posts$.state.get()).toEqual({
        data: undefined,
        error: undefined,
        isLoading: false,
        isReady: false,
      });
    });

    it('is also triggered by restorePods({ only: [asyncPod.state] })', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      void posts$.fetch('ada', 1);

      restorePods({ only: [posts$.state] });

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['reset']]);
    });

    it('leaves the request alone when only one field is restored', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);
      const request = posts$.fetch('ada', 1);

      restorePods({ only: [posts$.error] });
      calls[0].resolve('first page');
      await request;

      expect(calls[0].cancelReasons).toEqual([]);
      expect(posts$.data.get()).toBe('first page');
    });
  });

  describe('DevTools reporting', () => {
    function recordAsyncStatuses(): unknown[] {
      const actions: unknown[] = [];
      listenForDevToolsEvents((event: InstrumentationEvent) => actions.push(event.action));
      return actions;
    }

    it('reports a cancellation with its status and the remembered arguments', () => {
      const { fetchPosts } = createPostsFetcher();
      const actions = recordAsyncStatuses();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });
      void posts$.fetch('ada', 1);

      posts$.cancel();

      expect(actions).toEqual([
        { status: 'loading', args: ['ada', 1] },
        { status: 'cancelled', args: ['ada', 1] },
      ]);
    });

    it('reports a reset, with the arguments it went back to', () => {
      const { fetchPosts } = createPostsFetcher();
      const actions = recordAsyncStatuses();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts', initialArgs: ['ada', 1] });
      void posts$.fetch('grace', 2);

      restorePods();

      expect(actions[actions.length - 1]).toEqual({ status: 'reset', args: ['ada', 1] });
    });
  });
});
