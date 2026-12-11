import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';
import {
  core,
  observeQuery,
  reportsOf,
  reportSteps,
  sentReports,
  sleep,
} from './adapters.tanstack-query.helpers';

/**
 * In a browser (jsdom here): the timers TanStack Query sets only where there is a
 * `window`, and the component a React app reports its client from.
 */

const TODOS = 'Queries ["todos"]';
const stops: Array<() => void> = [];

afterEach(() => {
  cleanup();
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportQueryClient in a browser', () => {
  it('reports a query turning stale with time while it has an observer, as `stale`', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    stops.push(
      observeQuery(client, { queryKey: ['todos'], queryFn: async () => ['tea'], staleTime: 1000 }),
    );
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();
    await untilSent();

    expect(reportsOf(requests, TODOS, ['state', 'isStale']).slice(-2)).toEqual([
      { action: { type: 'success' }, state: 'fresh', ['isStale']: false },
      { action: { type: 'stale' }, state: 'stale', ['isStale']: true },
    ]);
  });
});

// (TanStack Query 5's bindings need React 18 or later)
const hasReact18 = typeof React.useSyncExternalStore === 'function';

describe.skipIf(!hasReact18)('reportQueryClient in a React app', () => {
  it('reports a client made in a component from a component under the provider', async () => {
    const { QueryClient, QueryClientProvider, useQueryClient, useQuery, useMutation } =
      await import('@tanstack/react-query');
    const requests = captureRequests();
    rocketStateMcp.enable();
    const madeClients: unknown[] = [];
    let addTodo: () => void = () => {};

    function ReportQueries() {
      const client = useQueryClient();
      React.useEffect(
        () => reportQueryClient(client, { identify: 'Queries', trackCalls: true }),
        [client],
      );
      return null;
    }
    function Todos() {
      const client = useQueryClient();
      const todos = useQuery({ queryKey: ['todos'], queryFn: async () => ['tea'] });
      const mutation = useMutation({
        mutationFn: async (title: string) => title,
        onSuccess: () => client.invalidateQueries({ queryKey: ['todos'] }),
      });
      addTodo = () => mutation.mutate('cake');
      return <p>{todos.data?.join(', ')}</p>;
    }
    function App() {
      const [client] = React.useState(() => {
        const made = new QueryClient();
        madeClients.push(made);
        return made;
      });
      return (
        <QueryClientProvider client={client}>
          <ReportQueries />
          <Todos />
        </QueryClientProvider>
      );
    }

    const { container } = render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
    await sleep(20);
    act(() => {});
    await untilSent();
    const before = sentReports(requests).length;
    addTodo();
    await sleep(20);
    act(() => {});
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(reportsOf(requests, TODOS, ['state', 'data']).slice(-1)[0]).toEqual({
      action: { type: 'success' },
      state: 'stale',
      data: ['tea'],
    });
    // The hook's `onSuccess` called the client's own method, which the report reached
    expect(reportSteps(requests).slice(before)).toEqual(
      expect.arrayContaining([
        ['Queries calls', { type: 'invalidateQueries', matched: 1 }],
        [TODOS, { type: 'invalidate' }, 'invalidateQueries'],
        [TODOS, { type: 'fetch' }, 'invalidateQueries'],
      ]),
    );
    expect(madeClients.length).toBeGreaterThanOrEqual(1);
  });
});
