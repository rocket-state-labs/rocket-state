import React, { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { restorePods, type AsyncPod, type CancelReason, type InstrumentationEvent } from '../src';
import { onCancel } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { useAsyncPod, usePodValue } from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { act, cleanup, render } from './helpers/reactHarness';

interface PendingCall {
  args: unknown[];
  resolve: (value: string) => void;
  cancelReasons: CancelReason[];
}

/** A fetcher `(userId, page)` whose calls stay pending until the test resolves them. */
function createPostsFetcher(tag = 'posts') {
  const calls: PendingCall[] = [];
  const fetchPosts = (userId?: string, page?: number): Promise<string> =>
    new Promise<string>((resolve) => {
      const call: PendingCall = { args: [userId, page], resolve, cancelReasons: [] };
      onCancel((reason) => call.cancelReasons.push(reason));
      calls.push(call);
    });
  return { fetchPosts, calls, tag };
}

function trueFlags(reason: CancelReason): string[] {
  return Object.entries(reason)
    .filter(([, isSet]) => isSet)
    .map(([name]) => name);
}

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

/**
 * Runs `work`, then lets the promise callbacks it unblocked run. A response
 * arrives outside of any `act()`, exactly as it does in an app, so React is told
 * not to expect one for that moment.
 */
async function letResponsesArrive(work: () => void): Promise<void> {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    work();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  }
  act(() => {});
}

type PostsPod = AsyncPod<string, [userId?: string, page?: number]>;

describe('useAsyncPod()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('the pod it returns', () => {
    it('is the same async pod on every render', () => {
      const { fetchPosts } = createPostsFetcher();
      const receivedPods: PostsPod[] = [];
      function Posts({ page }: { page: number }) {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', page] });
        receivedPods.push(posts$);
        return null;
      }
      const { rerender } = render(<Posts page={1} />);

      rerender(<Posts page={2} />);

      expect(receivedPods[0]).toBe(receivedPods[1]);
    });

    it('stays idle and fetches nothing without initialArgs', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts);
        return <span>{String(usePodValue(posts$.isLoading))}</span>;
      }

      const { container } = render(<Posts />);

      expect(container.textContent).toBe('false');
      expect(calls).toEqual([]);
    });

    it('is not reset by a bare restorePods(), and is reset when listed in only', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      let postsPod: PostsPod | undefined;
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        postsPod = posts$;
        return <span>{usePodValue(posts$.data) ?? 'nothing'}</span>;
      }
      const { container } = render(<Posts />);
      await letResponsesArrive(() => calls[0].resolve('first page'));

      act(() => restorePods());
      expect(container.textContent).toBe('first page');

      act(() => restorePods({ only: postsPod === undefined ? [] : [postsPod.state] }));
      expect(container.textContent).toBe('nothing');
      expect(postsPod?.isLoading.get()).toBe(false);
    });
  });

  describe('the first fetch', () => {
    it('starts when the component mounts, not during render', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      const callCountsDuringRender: number[] = [];
      function Posts() {
        useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        callCountsDuringRender.push(calls.length);
        return null;
      }

      render(<Posts />);

      expect(callCountsDuringRender[0]).toBe(0);
      expect(calls.map((call) => call.args)).toEqual([['ada', 1]]);
    });

    it('already shows isLoading on the first render, without an extra render for it', () => {
      const { fetchPosts } = createPostsFetcher();
      const renderedLoadingStates: boolean[] = [];
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        renderedLoadingStates.push(usePodValue(posts$.isLoading));
        return null;
      }

      render(<Posts />);

      expect(renderedLoadingStates).toEqual([true]);
    });

    it('renders the data once the response arrives', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        const isLoading = usePodValue(posts$.isLoading);
        const data = usePodValue(posts$.data);
        return <span>{isLoading ? 'loading' : data}</span>;
      }
      const { container } = render(<Posts />);
      expect(container.textContent).toBe('loading');

      await letResponsesArrive(() => calls[0].resolve('first page'));

      expect(container.textContent).toBe('first page');
    });

    it('fetches nothing on a server, shows loading, and prints no warning', () => {
      vi.stubGlobal('window', undefined);
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        return <span>{posts$.isLoading.peek() ? 'loading' : 'idle'}</span>;
      }

      const html = renderToString(<Posts />);

      expect(html).toContain('loading');
      expect(calls).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
    });
  });

  describe('later renders', () => {
    it('calls the fetcher of the latest render', () => {
      const first = createPostsFetcher('first');
      const second = createPostsFetcher('second');
      let postsPod: PostsPod | undefined;
      function Posts({ fetcher }: { fetcher: typeof first.fetchPosts }) {
        postsPod = useAsyncPod(fetcher, { initialArgs: ['ada', 1] });
        return null;
      }
      const { rerender } = render(<Posts fetcher={first.fetchPosts} />);

      rerender(<Posts fetcher={second.fetchPosts} />);
      act(() => void postsPod?.refetch());

      expect(first.calls).toHaveLength(1);
      expect(second.calls.map((call) => call.args)).toEqual([['ada', 1]]);
    });

    it('reads the options once: a changed initialArgs prop starts nothing', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts({ page }: { page: number }) {
        useAsyncPod(fetchPosts, { initialArgs: ['ada', page] });
        return null;
      }
      const { rerender } = render(<Posts page={1} />);

      rerender(<Posts page={2} />);

      expect(calls.map((call) => call.args)).toEqual([['ada', 1]]);
    });

    it('fetches again with new arguments when the component calls fetch()', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      let postsPod: PostsPod | undefined;
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        postsPod = posts$;
        return <span>{usePodValue(posts$.data) ?? 'nothing'}</span>;
      }
      const { container } = render(<Posts />);

      act(() => void postsPod?.fetch(undefined, 2));
      await letResponsesArrive(() => calls[1].resolve('second page'));

      expect(calls[1].args).toEqual(['ada', 2]);
      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['replaced']]);
      expect(container.textContent).toBe('second page');
    });
  });

  describe('unmounting', () => {
    it('tells the request in flight that its component unmounted', () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        return null;
      }
      const { unmount } = render(<Posts />);

      unmount();

      expect(calls[0].cancelReasons.map(trueFlags)).toEqual([['unmounted']]);
    });

    it('writes nothing when the response arrives after the unmount', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      let postsPod: PostsPod | undefined;
      function Posts() {
        postsPod = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        return null;
      }
      const { unmount } = render(<Posts />);
      unmount();
      const stateAtUnmount = postsPod?.state.peek();

      await letResponsesArrive(() => calls[0].resolve('too late'));

      expect(postsPod?.state.peek()).toBe(stateAtUnmount);
      expect(postsPod?.data.peek()).toBeUndefined();
    });

    it('calls no cancel function when nothing is in flight', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        return null;
      }
      const { unmount } = render(<Posts />);
      await letResponsesArrive(() => calls[0].resolve('first page'));

      unmount();

      expect(calls[0].cancelReasons).toEqual([]);
    });

    it('ends up with exactly one live request inside <StrictMode>, and its data lands', async () => {
      const { fetchPosts, calls } = createPostsFetcher();
      function Posts() {
        const posts$ = useAsyncPod(fetchPosts, { initialArgs: ['ada', 1] });
        return <span>{usePodValue(posts$.data) ?? 'nothing'}</span>;
      }
      const { container } = render(
        <StrictMode>
          <Posts />
        </StrictMode>,
      );

      // React 18+ mounts, unmounts and mounts again in development; older versions mount once
      const liveCalls = calls.filter((call) => call.cancelReasons.length === 0);
      const cutShortCalls = calls.filter((call) => call.cancelReasons.length > 0);
      expect(liveCalls).toHaveLength(1);
      expect(
        cutShortCalls.every((call) => trueFlags(call.cancelReasons[0])[0] === 'unmounted'),
      ).toBe(true);

      await letResponsesArrive(() => liveCalls[0].resolve('first page'));

      expect(container.textContent).toBe('first page');
    });
  });

  describe('DevTools reporting', () => {
    it('reports under the name of the hook, starting when the fetch starts', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const { fetchPosts, calls } = createPostsFetcher();
      const eventCountsDuringRender: number[] = [];
      function Posts() {
        useAsyncPod(fetchPosts, { initialArgs: ['ada', 1], identify: 'Posts' });
        eventCountsDuringRender.push(events.length);
        return null;
      }
      render(<Posts />);
      await letResponsesArrive(() => calls[0].resolve('first page'));

      expect(eventCountsDuringRender[0]).toBe(0);
      expect(events.map((event) => [event.source, event.identify, event.action])).toEqual([
        ['useAsyncPod', 'Posts', { status: 'loading', args: ['ada', 1] }],
        ['useAsyncPod', 'Posts', { status: 'success', args: ['ada', 1] }],
      ]);
    });
  });
});
