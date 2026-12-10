import { describe, it, expect, afterEach, expectTypeOf } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite, type InstrumentationEvent } from '../src';
import { asyncPod } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

interface PendingCall {
  args: unknown[];
  resolve: (value: string) => void;
  reject: (reason: unknown) => void;
}

/** A fetcher of posts `(userId, page)` whose calls stay pending until the test settles them. */
function createPostsFetcher() {
  const calls: PendingCall[] = [];
  const fetchPosts = (userId?: string, page?: number): Promise<string> =>
    new Promise<string>((resolve, reject) => {
      calls.push({ args: [userId, page], resolve, reject });
    });
  return { fetchPosts, calls };
}

/** Lets promise callbacks that are already queued run. */
function waitForPendingCallbacks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The status and the origin of every report of the async pod, in order. */
function recordReports(): Array<[string, string | undefined]> {
  const reports: Array<[string, string | undefined]> = [];
  listenForDevToolsEvents((event: InstrumentationEvent) => {
    if (event.source === 'asyncPod') {
      reports.push([(event.action as { status: string }).status, event.origin]);
    }
  });
  return reports;
}

describe('asyncPod(): origin', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('.fetch(...args, origin)', () => {
    it('does not hand the origin to the fetcher or remember it as an argument', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts);

      void posts$.fetch('ada', 2, origin('RefreshButton'));
      void posts$.refetch();

      expect(calls.map((call) => call.args)).toEqual([
        ['ada', 2],
        ['ada', 2],
      ]);
    });

    it('accepts the origin after fewer arguments than the fetcher takes', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { initialArgs: ['ada', 1] });

      void posts$.fetch('grace', origin('UserMenu'));
      void posts$.fetch(origin('RefreshButton'));

      expect(calls.slice(1).map((call) => call.args)).toEqual([
        ['grace', 1],
        ['grace', 1],
      ]);
    });

    it('is on every report of that request: loading, then success', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      void posts$.fetch('ada', 1, origin('RefreshButton'));
      calls[0].resolve('first page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', 'RefreshButton'],
        ['success', 'RefreshButton'],
      ]);
    });

    it('is on the error report of that request', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      void posts$.fetch('ada', 1, origin('RefreshButton'));
      calls[0].reject(new Error('offline'));
      await waitForPendingCallbacks();

      expect(reports[1]).toEqual(['error', 'RefreshButton']);
    });

    it('keeps each request with its own origin when one replaces another', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      void posts$.fetch('ada', 1, origin('First'));
      void posts$.fetch('ada', 2, origin('Second'));
      calls[0].resolve('ignored');
      calls[1].resolve('second page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', 'First'],
        ['loading', 'Second'],
        ['success', 'Second'],
      ]);
    });
  });

  describe('.refetch(origin) and .cancel(origin)', () => {
    it('reports a refetch with its origin', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      void posts$.refetch(origin('PullToRefresh'));
      calls[0].resolve('page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', 'PullToRefresh'],
        ['success', 'PullToRefresh'],
      ]);
    });

    it('reports a cancellation with the origin given to .cancel()', () => {
      const reports = recordReports();
      const { fetchPosts } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      void posts$.fetch('ada', 1, origin('RefreshButton'));
      posts$.cancel(origin('CloseButton'));

      expect(reports).toEqual([
        ['loading', 'RefreshButton'],
        ['cancelled', 'CloseButton'],
      ]);
    });

    it('does not take an event handed to refetch or cancel for an origin', () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });
      const clickEvent = { type: 'click', name: 'not an origin' };

      void (posts$.refetch as (event: unknown) => Promise<void>)(clickEvent);
      (posts$.cancel as (event: unknown) => void)(clickEvent);

      expect(calls).toHaveLength(1);
      expect(reports).toEqual([
        ['loading', undefined],
        ['cancelled', undefined],
      ]);
    });
  });

  describe('an origin that is already active', () => {
    it('is kept for the response of a fetch made inside launchPods(work, origin)', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });

      launchPods(() => void posts$.fetch('ada', 1), origin('OpenScreen'));
      calls[0].resolve('page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', 'OpenScreen'],
        ['success', 'OpenScreen'],
      ]);
    });

    it('is the labelled satellite that started the fetch', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      const posts$ = asyncPod(fetchPosts, { identify: 'Posts' });
      const userId$ = pod('ada');
      satellite(() => void posts$.fetch(userId$.get(), 1), { identify: 'Load posts of user' });

      calls[0].resolve('page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', 'satellite/Load posts of user'],
        ['success', 'satellite/Load posts of user'],
      ]);
    });

    it('is absent for a fetch started by initialArgs', async () => {
      const reports = recordReports();
      const { fetchPosts, calls } = createPostsFetcher();
      asyncPod(fetchPosts, { identify: 'Posts', initialArgs: ['ada', 1] });

      calls[0].resolve('page');
      await waitForPendingCallbacks();

      expect(reports).toEqual([
        ['loading', undefined],
        ['success', undefined],
      ]);
    });
  });

  describe('types', () => {
    it('accepts an origin after any leading arguments, and only there', () => {
      const posts$ = asyncPod(async (userId: string, page: number) => `${userId}:${page}`);

      expectTypeOf(posts$.fetch).toBeCallableWith('ada', 2, origin('R'));
      expectTypeOf(posts$.fetch).toBeCallableWith('ada', origin('R'));
      expectTypeOf(posts$.fetch).toBeCallableWith(origin('R'));
      expectTypeOf(posts$.fetch).toBeCallableWith(undefined, 2, origin('R'));
      expectTypeOf(posts$.fetch).toBeCallableWith('ada', 2);
    });
  });
});
