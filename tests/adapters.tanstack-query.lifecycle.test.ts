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
  sleep,
} from './adapters.tanstack-query.helpers';

const TODOS = 'Queries ["todos"]';
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  core.onlineManager.setOnline(true);
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function reportedClient() {
  const client = new core.QueryClient();
  stops.push(reportQueryClient(client, { identify: 'Queries' }));
  return client;
}

/**
 * A query whose fetch is still running whenever it is cancelled: it never answers. (One that
 * answered after 30 ms answered before the test's next line ran, on a busy machine.)
 */
function observeSlowQuery(client: InstanceType<typeof core.QueryClient>): void {
  stops.push(
    observeQuery(client, {
      queryKey: ['todos'],
      queryFn: () => new Promise<string[]>(() => {}),
    }),
  );
}

// Before 5.85.2 a cancelled fetch is an `error` action carrying a `CancelledError`; from
// 5.85.2 on, a `setState` that puts the query back as it was. Both are `cancelled`
const cancellationKind = isQueryCoreAtLeast('5.85.2') ? 'a `setState`' : 'an `error`';

describe(`reportQueryClient: a cancelled fetch (${cancellationKind} in this release)`, () => {
  it('reports a fetch cancelled with the data it had kept as `cancelled`, not as an error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['old']);
    observeSlowQuery(client);
    await sleep(5);
    await client.cancelQueries({ queryKey: ['todos'] });
    await sleep(10);
    await untilSent();

    expect(
      reportsOf(requests, TODOS, ['status', 'fetchStatus', 'data', 'error']).slice(-2),
    ).toEqual([
      {
        action: { type: 'fetch' },
        status: 'success',
        fetchStatus: 'fetching',
        data: ['old'],
        error: null,
      },
      {
        action: { type: 'cancelled' },
        status: 'success',
        fetchStatus: 'idle',
        data: ['old'],
        error: null,
      },
    ]);
  });

  it('reports a first fetch cancelled as `cancelled`, the query left without data', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    observeSlowQuery(client);
    await sleep(5);
    await client.cancelQueries({ queryKey: ['todos'] }).catch(() => {});
    await sleep(10);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['status', 'fetchStatus']).slice(-2)).toEqual([
      { action: { type: 'fetch' }, status: 'pending', fetchStatus: 'fetching' },
      { action: { type: 'cancelled' }, status: 'pending', fetchStatus: 'idle' },
    ]);
  });

  it('reports a fetch cancelled without reverting as `cancelled`, its error `CancelledError`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['old']);
    observeSlowQuery(client);
    await sleep(5);
    await client.cancelQueries({ queryKey: ['todos'] }, { revert: false }).catch(() => {});
    await sleep(10);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['status', 'error']).slice(-1)[0]).toEqual({
      action: { type: 'cancelled' },
      status: 'error',
      error: 'CancelledError',
    });
  });

  it('reports a `setState` that ends no fetch as `setState`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['old']);
    client
      .getQueryCache()
      .find({ queryKey: ['todos'] })
      ?.setState({ fetchStatus: 'idle' });
    await untilSent();

    expect(reportsOf(requests, TODOS, []).slice(-1)[0]).toEqual({ action: { type: 'setState' } });
  });
});

describe('reportQueryClient: hydration', () => {
  it('reports a query hydration makes as added, with its data', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const server = new core.QueryClient();
    server.setQueryData(['todos'], ['from the server']);
    const client = reportedClient();
    core.hydrate(client, core.dehydrate(server));
    await untilSent();

    expect(reportsOf(requests, TODOS, ['status', 'data'])).toEqual([
      { action: { type: 'added' }, status: 'success', data: ['from the server'] },
    ]);
  });

  it('reports newer data hydrated into a query that exists as `setState`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const server = new core.QueryClient();
    const client = reportedClient();
    client.setQueryData(['todos'], ['old']);
    await sleep(2);
    server.setQueryData(['todos'], ['newer']);
    core.hydrate(client, core.dehydrate(server));
    await untilSent();

    expect(reportsOf(requests, TODOS, ['data']).slice(-1)[0]).toEqual({
      action: { type: 'setState' },
      data: ['newer'],
    });
  });
});

describe('reportQueryClient: kinds of queries', () => {
  it('reports an infinite query fetching its next page, with the direction while it fetches', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    const observer = new core.InfiniteQueryObserver(client, {
      queryKey: ['todos'],
      queryFn: async ({ pageParam = 0 }: { pageParam?: number }) => {
        await sleep(5);
        return { page: pageParam };
      },
      initialPageParam: 0,
      getNextPageParam: (lastPage: { page: number }) => lastPage.page + 1,
    } as never);
    stops.push(observer.subscribe(() => {}));
    await sleep(20);
    await untilSent();
    const before = reportsOf(requests, TODOS).length;
    // (TanStack Query 4 has no first page parameter: the first is `undefined`, sent as null)
    const firstParameter = isQueryCoreAtLeast('5.0.0') ? 0 : null;
    await observer.fetchNextPage();
    await untilSent();

    expect(reportsOf(requests, TODOS, ['state', 'fetchMore', 'data']).slice(before)).toEqual([
      {
        action: { type: 'fetch' },
        state: 'fetching',
        fetchMore: 'forward',
        data: { pages: [{ page: 0 }], pageParams: [firstParameter] },
      },
      {
        action: { type: 'success' },
        state: 'stale',
        data: { pages: [{ page: 0 }, { page: 1 }], pageParams: [firstParameter, 1] },
      },
    ]);
  });

  it('reports a disabled query as added and observed, and never fetching', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    stops.push(
      observeQuery(client, { queryKey: ['todos'], enabled: false, queryFn: answerSoon(() => 1) }),
    );
    await sleep(20);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['status', 'fetchStatus', 'observers'])).toEqual([
      { action: { type: 'added' }, status: 'pending', fetchStatus: 'idle', observers: 0 },
      { action: { type: 'observers' }, status: 'pending', fetchStatus: 'idle', observers: 1 },
    ]);
  });

  // (`skipToken` is there from TanStack Query 5.25.0)
  it.skipIf(!('skipToken' in core))(
    'reports a query given `skipToken` as added and observed, and never fetching',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const client = reportedClient();
      const skipToken = (core as Record<string, unknown>)['skipToken'];
      stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: skipToken }));
      await sleep(20);
      await untilSent();

      expect(reportsOf(requests, TODOS, ['fetchStatus'])).toEqual([
        { action: { type: 'added' }, fetchStatus: 'idle' },
        { action: { type: 'observers' }, fetchStatus: 'idle' },
      ]);
    },
  );

  it('reports a query that waits for the network as paused, then its continuation', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.mount();
    stops.push(() => client.unmount());
    core.onlineManager.setOnline(false);
    stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ['tea']) }));
    await sleep(10);
    core.onlineManager.setOnline(true);
    await sleep(20);
    await untilSent();

    const steps = reportsOf(requests, TODOS, ['state', 'fetchStatus']).slice(2);
    expect(steps[0]).toEqual({ action: { type: 'fetch' }, state: 'paused', fetchStatus: 'paused' });
    expect(steps.slice(-2)).toEqual([
      { action: { type: 'continue' }, state: 'fetching', fetchStatus: 'fetching' },
      { action: { type: 'success' }, state: 'stale', fetchStatus: 'idle' },
    ]);
  });
});
