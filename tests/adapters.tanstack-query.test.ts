import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import {
  answerSoon,
  core,
  isQueryCoreAtLeast,
  observeQuery,
  reportsOf,
  reportSteps,
  sentReports,
  sleep,
} from './adapters.tanstack-query.helpers';

const TODOS = 'Queries ["todos"]';
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function reportedClient(options: Partial<Parameters<typeof reportQueryClient>[1]> = {}) {
  const client = new core.QueryClient();
  stops.push(reportQueryClient(client, { identify: 'Queries', ...options }));
  return client;
}

describe('reportQueryClient: a query', () => {
  it('reports a first fetch: added, its observer, the fetch and its success', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ['tea']) }));
    await sleep(30);
    await untilSent();

    expect(
      reportsOf(requests, TODOS, ['state', 'status', 'fetchStatus', 'observers', 'data']),
    ).toEqual([
      {
        action: { type: 'added' },
        state: 'inactive',
        status: 'pending',
        fetchStatus: 'idle',
        observers: 0,
      },
      {
        action: { type: 'observers' },
        state: 'stale',
        status: 'pending',
        fetchStatus: 'idle',
        observers: 1,
      },
      {
        action: { type: 'fetch' },
        state: 'fetching',
        status: 'pending',
        fetchStatus: 'fetching',
        observers: 1,
      },
      {
        action: { type: 'success' },
        state: 'stale',
        status: 'success',
        fetchStatus: 'idle',
        observers: 1,
        data: ['tea'],
      },
    ]);
  });

  it('reports every field of its value as plain data, and never the query itself', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    stops.push(
      observeQuery(client, {
        queryKey: ['todos', { page: 1 }],
        queryFn: answerSoon(() => ['tea']),
        meta: { screen: 'list' },
      }),
    );
    await sleep(30);
    await untilSent();

    const last = sentReports(requests).slice(-1)[0];
    expect(last?.label).toBe('Queries ["todos",{"page":1}]');
    expect(last?.value).toEqual({
      queryKey: ['todos', { page: 1 }],
      state: 'stale',
      status: 'success',
      fetchStatus: 'idle',
      ['isStale']: true,
      isInvalidated: false,
      observers: 1,
      data: ['tea'],
      dataUpdatedAt: expect.any(Number),
      error: null,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      ...(isQueryCoreAtLeast('4.13.0') ? { fetchFailureReason: null } : {}),
      meta: { screen: 'list' },
    });
  });

  it('reports a refetch with the actions of the fetch and its success', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    let answers = 0;
    stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ++answers) }));
    await sleep(30);
    await untilSent();
    const before = reportsOf(requests, TODOS).length;
    await client.refetchQueries({ queryKey: ['todos'] });
    await untilSent();

    expect(reportsOf(requests, TODOS, ['state', 'fetchStatus', 'data']).slice(before)).toEqual([
      { action: { type: 'fetch' }, state: 'fetching', fetchStatus: 'fetching', data: 1 },
      { action: { type: 'success' }, state: 'stale', fetchStatus: 'idle', data: 2 },
    ]);
  });

  it('reports a query that fails after its retries: each failed try, then the error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    let tries = 0;
    stops.push(
      observeQuery(client, {
        queryKey: ['todos'],
        retry: 1,
        retryDelay: 1,
        queryFn: async () => {
          tries += 1;
          throw new TypeError(`Failed to fetch (${tries})`);
        },
      }),
    );
    await sleep(40);
    await untilSent();

    // (Before 4.13.0 the action of a failed try carries no error, and the state keeps none)
    const failedMessage = isQueryCoreAtLeast('4.13.0')
      ? { message: 'TypeError: Failed to fetch (1)' }
      : {};
    expect(reportsOf(requests, TODOS, ['status', 'fetchFailureCount', 'error']).slice(2)).toEqual([
      { action: { type: 'fetch' }, status: 'pending', fetchFailureCount: 0, error: null },
      {
        action: { type: 'failed', failureCount: 1, ...failedMessage },
        status: 'pending',
        fetchFailureCount: 1,
        error: null,
      },
      {
        action: { type: 'error', message: 'TypeError: Failed to fetch (2)' },
        status: 'error',
        fetchFailureCount: 2,
        error: 'TypeError: Failed to fetch (2)',
      },
    ]);
  });

  it('ends the label of a query `removeQueries` removes, once', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    const unmount = observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => 1) });
    await sleep(30);
    client.removeQueries({ queryKey: ['todos'] });
    // (The observer of the removed query goes on, and its unmount is an event of that query)
    unmount();
    await sleep(10);
    await untilSent();

    expect(reportSteps(requests).slice(-2)).toEqual([
      [TODOS, { type: 'success' }],
      [TODOS, 'ended'],
    ]);
  });

  it('ends the label of a query the cache collects as garbage', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    const unmount = observeQuery(client, {
      queryKey: ['todos'],
      queryFn: answerSoon(() => 1),
      gcTime: 0,
      cacheTime: 0,
    });
    await sleep(30);
    unmount();
    await sleep(20);
    await untilSent();

    expect(reportSteps(requests).slice(-2)).toEqual([
      [TODOS, { type: 'observers' }],
      [TODOS, 'ended'],
    ]);
    expect(reportsOf(requests, TODOS, ['state', 'observers']).slice(-2)[0]).toEqual({
      action: { type: 'observers' },
      state: 'inactive',
      observers: 0,
    });
  });

  it('reports a query made again under a removed one’s key as a new label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], 1);
    client.removeQueries({ queryKey: ['todos'] });
    client.setQueryData(['todos'], 2);
    await untilSent();

    expect(reportSteps(requests)).toEqual([
      ['Queries mutations', undefined],
      [TODOS, { type: 'added' }],
      [TODOS, { type: 'success' }, 'setQueryData'],
      [TODOS, 'ended'],
      [TODOS, { type: 'added' }],
      [TODOS, { type: 'success' }, 'setQueryData'],
    ]);
  });

  it('reports an observer mounting and unmounting, with the query `inactive` once none is left', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['tea']);
    const unmount = observeQuery(client, { queryKey: ['todos'], staleTime: 60_000 });
    unmount();
    await untilSent();

    expect(reportsOf(requests, TODOS, ['state', 'observers'])).toEqual([
      { action: { type: 'added' }, state: 'inactive', observers: 0 },
      { action: { type: 'success' }, origin: 'setQueryData', state: 'inactive', observers: 0 },
      { action: { type: 'observers' }, state: 'fresh', observers: 1 },
      { action: { type: 'observers' }, state: 'inactive', observers: 0 },
    ]);
  });

  it('reports nothing for an observer whose options are set again at every render', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['tea']);
    const observer = new core.QueryObserver(client, {
      queryKey: ['todos'],
      staleTime: 60_000,
    } as never);
    stops.push(observer.subscribe(() => {}));
    await untilSent();
    const before = sentReports(requests).length;
    // What `useQuery` does at every render with options written inline
    for (let render = 0; render < 50; render += 1) {
      observer.setOptions({
        queryKey: ['todos'],
        staleTime: 60_000,
        select: (data: unknown) => data,
      } as never);
    }
    await untilSent();

    expect(sentReports(requests).length).toBe(before);
  });

  it('reports a burst of 50 queries with 3 observers each in 300 reports', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    let events = 0;
    stops.push(client.getQueryCache().subscribe(() => (events += 1)));
    for (let item = 0; item < 50; item += 1) {
      for (let observer = 0; observer < 3; observer += 1) {
        stops.push(
          observeQuery(client, { queryKey: ['item', item], queryFn: answerSoon(() => item) }),
        );
      }
    }
    await sleep(40);
    await untilSent();

    // Each query: added, three observers, the fetch and its success
    expect(
      sentReports(requests).filter((report) => report.label !== 'Queries mutations'),
    ).toHaveLength(300);
    expect(events).toBeGreaterThanOrEqual(600);
  });

  it('reports a state once when another listener writes inside the library’s dispatch', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    // A listener of the app, called before the adapter's, writes again as it hears a write
    let hasWritten = false;
    stops.push(
      client.getQueryCache().subscribe((event) => {
        if (event.type === 'updated' && !hasWritten) {
          hasWritten = true;
          client.setQueryData(['todos'], 'second');
        }
      }),
    );
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    client.setQueryData(['todos'], 'first');
    await untilSent();

    expect(reportsOf(requests, TODOS, ['data'])).toEqual([
      { action: { type: 'added' } },
      { action: { type: 'success' }, origin: 'setQueryData', data: 'second' },
    ]);
  });

  it('reports the query an observer of a removed query makes again as a new label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    const observer = new core.QueryObserver(client, {
      queryKey: ['todos'],
      queryFn: answerSoon(() => 1),
    } as never);
    const unmount = observer.subscribe(() => {});
    await sleep(30);
    client.removeQueries({ queryKey: ['todos'] });
    await observer.refetch();
    unmount();
    await untilSent();

    expect(reportSteps(requests).slice(4)).toEqual([
      [TODOS, { type: 'success' }],
      [TODOS, 'ended'],
      [TODOS, { type: 'added' }],
      [TODOS, { type: 'observers' }],
      [TODOS, { type: 'fetch' }],
      [TODOS, { type: 'success' }],
      [TODOS, { type: 'observers' }],
    ]);
  });

  it('reports queries that were in the cache as it is called, without an action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    client.setQueryData(['todos'], ['tea']);
    client.setQueryData(['user'], { name: 'Ada' });
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    await untilSent();

    expect(reportSteps(requests)).toEqual([
      [TODOS, undefined],
      ['Queries ["user"]', undefined],
      ['Queries mutations', undefined],
    ]);
  });

  it('reports TanStack Query 4’s `loading` as `pending`, the one word of both majors', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['tea']);
    // (What a query of TanStack Query 4 holds before its first data)
    client
      .getQueryCache()
      .find({ queryKey: ['todos'] })
      ?.setState({ status: 'loading' as never });
    await untilSent();

    expect(reportsOf(requests, TODOS, ['status']).slice(-1)[0]).toEqual({
      action: { type: 'setState' },
      status: 'pending',
    });
  });

  it('sends nothing for a query removed before any session saw it, nor for one it left out', async () => {
    const requests = captureRequests();
    const client = reportedClient({ shouldReportQuery: (query) => query.queryKey[0] !== 'secret' });
    client.setQueryData(['todos'], ['tea']);
    client.removeQueries({ queryKey: ['todos'] });
    rocketStateMcp.enable();
    client.setQueryData(['secret'], 'hidden');
    client.removeQueries({ queryKey: ['secret'] });
    await untilSent();

    expect(reportSteps(requests)).toEqual([['Queries mutations', undefined]]);
  });
});
