import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import {
  answerSoon,
  core,
  isQueryCoreAtLeast,
  observeQuery,
  reportSteps,
  sentReports,
  sleep,
} from './adapters.tanstack-query.helpers';

const TODOS = 'Queries ["todos"]';
const CALLS = 'Queries calls';
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

type Client = InstanceType<typeof core.QueryClient>;

function trackedClient(): Client {
  const client = new core.QueryClient();
  stops.push(reportQueryClient(client, { identify: 'Queries', trackCalls: true }));
  return client;
}

/** A client whose `todos` query has been fetched once, by an observer that stays. */
async function clientWithTodos(): Promise<Client> {
  const client = trackedClient();
  let answers = 0;
  stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ++answers) }));
  await sleep(20);
  return client;
}

/** The value of the calls' label in its last report. */
function lastCalls(requests: Parameters<typeof sentReports>[0]): unknown {
  return sentReports(requests)
    .filter((report) => report.label === CALLS)
    .slice(-1)[0]?.value;
}

describe('reportQueryClient with `trackCalls`', () => {
  it('reports an `invalidateQueries` that matched no query, which the cache says nothing of', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = await clientWithTodos();
    await untilSent();
    const before = sentReports(requests).length;
    await client.invalidateQueries({ queryKey: ['todo'] });
    await untilSent();

    expect(reportSteps(requests).slice(before)).toEqual([
      [CALLS, { type: 'invalidateQueries', matched: 0 }],
    ]);
    expect(lastCalls(requests)).toEqual([
      { method: 'invalidateQueries', filters: { queryKey: ['todo'] }, matched: 0 },
    ]);
  });

  it('gives the reports made during a call the call as their origin, and the refetch’s answer none', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = await clientWithTodos();
    await untilSent();
    const before = sentReports(requests).length;
    await client.invalidateQueries({ queryKey: ['todos'], exact: true, refetchType: 'all' });
    await untilSent();

    expect(reportSteps(requests).slice(before)).toEqual([
      [CALLS, { type: 'invalidateQueries', matched: 1 }],
      [TODOS, { type: 'invalidate' }, 'invalidateQueries'],
      [TODOS, { type: 'fetch' }, 'invalidateQueries'],
      [TODOS, { type: 'success' }],
    ]);
    // (`refetchQueries`, which `invalidateQueries` calls, is part of it)
    expect(lastCalls(requests)).toEqual([
      {
        method: 'invalidateQueries',
        filters: { queryKey: ['todos'], exact: true, refetchType: 'all' },
        matched: 1,
      },
    ]);
  });

  it('notes each method with the queries it matched before it ran', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = await clientWithTodos();
    client.setQueryData(['user'], 'Ada');
    client.setQueriesData({ queryKey: ['user'] }, 'Grace');
    await client.refetchQueries({ queryKey: ['todos'] });
    await client.resetQueries({ queryKey: ['user'] });
    await client.cancelQueries({ stale: true });
    client.removeQueries();
    await untilSent();

    expect(lastCalls(requests)).toEqual([
      { method: 'setQueryData', filters: { queryKey: ['user'], exact: true }, matched: 0 },
      { method: 'setQueriesData', filters: { queryKey: ['user'] }, matched: 1 },
      { method: 'refetchQueries', filters: { queryKey: ['todos'] }, matched: 1 },
      { method: 'resetQueries', filters: { queryKey: ['user'] }, matched: 1 },
      { method: 'cancelQueries', filters: { stale: true }, matched: 2 },
      { method: 'removeQueries', filters: {}, matched: 2 },
    ]);
  });

  it('keeps `setQueryData` as the origin of a write made inside another call', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = trackedClient();
    client.setQueryData(['user'], 'Ada');
    client.setQueriesData({ queryKey: ['user'] }, 'Grace');
    await untilSent();

    expect(reportSteps(requests).slice(-2)).toEqual([
      [CALLS, { type: 'setQueriesData', matched: 1 }],
      ['Queries ["user"]', { type: 'success' }, 'setQueryData'],
    ]);
  });

  it('notes a predicate as there, and does not count with it, nor with a `type` that asks `enabled`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = await clientWithTodos();
    const plainClient = new core.QueryClient();
    plainClient.setQueryData(['todos'], 1);
    stops.push(observeQuery(plainClient, { queryKey: ['todos'], staleTime: 60_000 }));
    let predicateCalls = 0;
    const predicate = () => {
      predicateCalls += 1;
      return false;
    };
    await plainClient.invalidateQueries({ predicate });
    const callsWithoutAdapter = predicateCalls;
    predicateCalls = 0;
    await client.invalidateQueries({ predicate });
    await client.refetchQueries({ type: 'active' });
    await untilSent();

    expect(predicateCalls).toBe(callsWithoutAdapter);
    expect(lastCalls(requests)).toEqual([
      { method: 'invalidateQueries', filters: { predicate: true } },
      { method: 'refetchQueries', filters: { type: 'active' } },
    ]);
  });

  it('holds the latest twenty calls, the newest last', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = trackedClient();
    for (let number = 1; number <= 22; number += 1) {
      client.removeQueries({ queryKey: ['call', number] });
    }
    await untilSent();

    const calls = lastCalls(requests) as Array<{ filters: { queryKey: unknown[] } }>;
    expect(calls).toHaveLength(20);
    expect(calls[0].filters.queryKey).toEqual(['call', 3]);
    expect(calls[19].filters.queryKey).toEqual(['call', 22]);
  });

  it('hands back what the method returns and throws, untouched', async () => {
    rocketStateMcp.enable();
    captureRequests();
    const client = trackedClient();
    const promise = client.refetchQueries({ queryKey: ['todos'] });

    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBeUndefined();
    expect(client.setQueryData(['todos'], 'tea')).toBe('tea');
    const { setQueryData } = client;
    expect(() => setQueryData(['todos'], 'cake')).toThrow();
  });

  it('notes nothing while no session is on, and passes every call on', async () => {
    const requests = captureRequests();
    const client = trackedClient();
    client.setQueryData(['todos'], 'tea');
    await client.invalidateQueries({ queryKey: ['todos'] });
    rocketStateMcp.enable();
    await untilSent();

    expect(client.getQueryData(['todos'])).toBe('tea');
    expect(lastCalls(requests)).toEqual([]);
  });

  it('puts every method back when the function it returned is called', () => {
    const client = new core.QueryClient();
    const stop = reportQueryClient(client, { identify: 'Queries', trackCalls: true });
    expect(Object.prototype.hasOwnProperty.call(client, 'invalidateQueries')).toBe(true);
    stop();

    expect(
      [
        'invalidateQueries',
        'refetchQueries',
        'resetQueries',
        'removeQueries',
        'cancelQueries',
      ].filter((method) => Object.prototype.hasOwnProperty.call(client, method)),
    ).toEqual([]);
  });

  it('puts back a method the client held as its own, and leaves one replaced since', () => {
    const client = new core.QueryClient();
    const ownSetQueryData = client.setQueryData.bind(client);
    client.setQueryData = ownSetQueryData;
    const stop = reportQueryClient(client, { identify: 'Queries', trackCalls: true });
    const laterRefetch = vi.fn(async () => {});
    client.refetchQueries = laterRefetch;
    stop();

    expect(client.setQueryData).toBe(ownSetQueryData);
    expect(client.refetchQueries).toBe(laterRefetch);
  });

  it('reports nothing of a client without it, and replaces none of its methods', () => {
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));

    expect(Object.keys(client).filter((key) => key.endsWith('Queries'))).toEqual([]);
  });

  // (TanStack Query 4 also takes the key first, and the filters after it: the form is read
  // on every release, though TanStack Query 5's types refuse it)
  it('reads the filters of a call given a key first', () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = trackedClient();
    client.setQueryData(['todos'], 'tea');
    const removeByKey = client.removeQueries as unknown as (
      queryKey: unknown[],
      filters: object,
    ) => void;
    removeByKey.call(client, ['todos'], { exact: true });

    return untilSent().then(() =>
      expect(lastCalls(requests)).toEqual([
        { method: 'setQueryData', filters: { queryKey: ['todos'], exact: true }, matched: 0 },
        { method: 'removeQueries', filters: { queryKey: ['todos'], exact: true }, matched: 1 },
      ]),
    );
  });

  it('wraps nothing of a client that has none of the methods', () => {
    const client = new core.QueryClient();
    const bareClient = {
      getQueryCache: () => client.getQueryCache(),
      getMutationCache: () => client.getMutationCache(),
    };
    const stop = reportQueryClient(bareClient, { identify: 'Queries', trackCalls: true });
    stop();

    expect(Object.keys(bareClient)).toEqual(['getQueryCache', 'getMutationCache']);
  });
});
