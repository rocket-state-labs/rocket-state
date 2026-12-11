import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import {
  answerSoon,
  core,
  observeQuery,
  reportsOf,
  reportSteps,
  runMutation,
  sentReports,
  sleep,
} from './adapters.tanstack-query.helpers';

const TODOS = 'Queries ["todos"]';
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** An error such as Axios throws: what it holds beside its message includes the request. */
class AxiosLikeError extends Error {
  override name = 'AxiosError';
  config = { headers: { Authorization: 'Bearer secret-token' } };
}

describe('reportQueryClient: what is shown of the data and the errors', () => {
  it('reports the data `serializeData` returns, for queries and mutations', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(
      reportQueryClient(client, {
        identify: 'Queries',
        serializeData: (data, owner) =>
          'queryKey' in owner ? { count: (data as unknown[]).length } : 'mutation data',
      }),
    );
    client.setQueryData(['todos'], ['tea', 'cake']);
    await runMutation(client, { mutationFn: async () => ({ token: 'secret' }) }, 'go');
    await untilSent();

    expect(reportsOf(requests, TODOS, ['data']).slice(-1)[0]).toEqual({
      action: { type: 'success' },
      origin: 'setQueryData',
      data: { count: 2 },
    });
    const mutations = sentReports(requests).slice(-1)[0]?.value as Record<
      string,
      { data: unknown }
    >;
    expect(Object.values(mutations).map((mutation) => mutation.data)).toEqual(['mutation data']);
  });

  it('leaves the data out when `serializeData` returns nothing or throws, and reports the rest', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(
      reportQueryClient(client, {
        identify: 'Queries',
        serializeData: (data) => {
          if (data === 'secret') {
            throw new Error('not this one');
          }
          return undefined;
        },
      }),
    );
    client.setQueryData(['todos'], 'secret');
    client.setQueryData(['user'], 'also hidden');
    await untilSent();

    const values = sentReports(requests).map((report) => report.value);
    expect(values.every((value) => value === undefined || !('data' in value))).toBe(true);
    expect(reportsOf(requests, TODOS, ['status']).slice(-1)[0]).toMatchObject({
      status: 'success',
    });
  });

  it('reports an error by its name and message, never what it carries beside', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    stops.push(
      observeQuery(client, {
        queryKey: ['todos'],
        retry: false,
        queryFn: async () => {
          throw new AxiosLikeError('Request failed with status code 401');
        },
      }),
    );
    await sleep(10);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['error']).slice(-1)[0]).toEqual({
      action: { type: 'error', message: 'AxiosError: Request failed with status code 401' },
      error: 'AxiosError: Request failed with status code 401',
    });
    expect(JSON.stringify(requests)).not.toContain('secret-token');
  });

  it('reports what is thrown without a message as it is', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    stops.push(
      observeQuery(client, {
        queryKey: ['todos'],
        retry: false,
        queryFn: async () => {
          throw { status: 404 };
        },
      }),
    );
    await sleep(10);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['error']).slice(-1)[0]).toEqual({
      action: { type: 'error', message: { status: 404 } },
      error: { status: 404 },
    });
  });

  it('names an error with a message and no name `Error`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    stops.push(
      observeQuery(client, {
        queryKey: ['todos'],
        retry: false,
        queryFn: async () => {
          throw { message: 'Not found', status: 404 };
        },
      }),
    );
    await sleep(10);
    await untilSent();

    expect(reportsOf(requests, TODOS, ['error']).slice(-1)[0]).toEqual({
      action: { type: 'error', message: 'Error: Not found' },
      error: 'Error: Not found',
    });
  });
});

describe('reportQueryClient: which queries and mutations are reported', () => {
  it('reports only the queries `shouldReportQuery` keeps, asking once per query', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const asked: string[] = [];
    const client = new core.QueryClient();
    stops.push(
      reportQueryClient(client, {
        identify: 'Queries',
        shouldReportQuery: (query) => {
          asked.push(query.queryHash);
          return query.queryKey[0] !== 'session';
        },
      }),
    );
    client.setQueryData(['session'], { token: 'secret' });
    client.setQueryData(['session'], { token: 'newer' });
    client.setQueryData(['todos'], ['tea']);
    await untilSent();

    expect(asked).toEqual(['["session"]', '["todos"]']);
    expect([...new Set(sentReports(requests).map((report) => report.label))]).toEqual([
      'Queries mutations',
      TODOS,
    ]);
  });

  it('leaves out a query or a mutation whose predicate throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(
      reportQueryClient(client, {
        identify: 'Queries',
        shouldReportQuery: () => {
          throw new Error('broken predicate');
        },
        shouldReportMutation: () => {
          throw new Error('broken predicate');
        },
      }),
    );
    client.setQueryData(['todos'], ['tea']);
    await runMutation(client, { mutationFn: async () => 1 }, undefined);
    await untilSent();

    expect(client.getQueryData(['todos'])).toEqual(['tea']);
    expect(reportSteps(requests)).toEqual([['Queries mutations', undefined]]);
  });

  it('never throws into the library when reading a query throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    client.setQueryData(['todos'], ['tea']);
    // (A query whose staleness cannot be read, as a broken observer would make it)
    const query = client.getQueryCache().find({ queryKey: ['todos'] }) as unknown as Record<
      string,
      unknown
    >;
    query['isStale'] = () => {
      throw new Error('cannot tell');
    };
    const heard: string[] = [];
    stops.push(client.getQueryCache().subscribe((event) => heard.push(event.type)));
    client.setQueryData(['todos'], ['cake']);
    stops.push(observeQuery(client, { queryKey: ['todos'], staleTime: 60_000 }));
    await untilSent();

    expect(client.getQueryData(['todos'])).toEqual(['cake']);
    expect(heard).toContain('updated');
    expect(reportsOf(requests, TODOS, ['data'])).toEqual([
      { action: { type: 'added' } },
      { action: { type: 'success' }, origin: 'setQueryData', data: ['tea'] },
    ]);
  });
});

describe('reportQueryClient: sessions', () => {
  it('reads nothing and calls none of the options while no session is on', async () => {
    const requests = captureRequests();
    const serializeData = vi.fn((data: unknown) => data);
    const shouldReportQuery = vi.fn(() => true);
    const client = new core.QueryClient();
    const getAll = vi.spyOn(client.getQueryCache(), 'getAll');
    stops.push(
      reportQueryClient(client, { identify: 'Queries', serializeData, shouldReportQuery }),
    );
    stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ['tea']) }));
    await sleep(20);
    await runMutation(client, { mutationFn: async () => 1 }, undefined);
    await untilSent();

    expect(requests).toHaveLength(0);
    expect(serializeData).not.toHaveBeenCalled();
    expect(shouldReportQuery).not.toHaveBeenCalled();
    expect(getAll).not.toHaveBeenCalled();
  });

  it('tells a session that starts later of every query and mutation the cache holds then', async () => {
    const requests = captureRequests();
    const client = new core.QueryClient();
    client.setQueryData(['user'], { name: 'Ada' });
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    client.setQueryData(['todos'], ['tea']);
    await runMutation(client, { mutationFn: async () => 1 }, undefined);
    rocketStateMcp.enable();
    await untilSent();

    expect(reportSteps(requests)).toEqual([
      ['Queries mutations', undefined],
      ['Queries ["user"]', undefined],
      [TODOS, undefined],
    ]);
    expect(requests[0].batch.state).toMatchObject({
      'Queries mutations': {
        [client.getMutationCache().getAll()[0].mutationId]: { status: 'success' },
      },
      [TODOS]: { data: ['tea'] },
    });
  });

  it('tells a new session of the queries the cache made between two sessions', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    stops.push(reportQueryClient(client, { identify: 'Queries' }));
    client.setQueryData(['user'], { name: 'Ada' });
    client.setQueryData(['cart'], []);
    rocketStateMcp.disable();
    client.setQueryData(['todos'], ['tea']);
    client.removeQueries({ queryKey: ['cart'] });
    rocketStateMcp.enable();
    await untilSent();

    const secondSession = requests.slice(-1)[0]?.batch.session.id;
    const steps = requests
      .filter((request) => request.batch.session.id === secondSession)
      .flatMap((request) => request.batch.events.map((event) => event.identify));
    expect(steps).toEqual(['Queries mutations', 'Queries ["user"]', TODOS]);
  });

  it('ends every label once, and hears nothing more, when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = new core.QueryClient();
    const stop = reportQueryClient(client, { identify: 'Queries', trackCalls: true });
    client.setQueryData(['todos'], ['tea']);
    stop();
    stop();
    client.setQueryData(['todos'], ['cake']);
    await runMutation(client, { mutationFn: async () => 1 }, undefined);
    await untilSent();

    expect(reportSteps(requests).slice(-3)).toEqual([
      [TODOS, 'ended'],
      ['Queries mutations', 'ended'],
      ['Queries calls', 'ended'],
    ]);
    expect(Object.prototype.hasOwnProperty.call(client, 'setQueryData')).toBe(false);
  });

  it('reports two clients under two names side by side', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = new core.QueryClient();
    const second = new core.QueryClient();
    stops.push(reportQueryClient(first, { identify: 'Main' }));
    stops.push(reportQueryClient(second, { identify: 'Admin' }));
    first.setQueryData(['todos'], 1);
    second.setQueryData(['todos'], 2);
    await untilSent();

    expect(reportsOf(requests, 'Main ["todos"]', ['data']).slice(-1)[0]).toMatchObject({ data: 1 });
    expect(reportsOf(requests, 'Admin ["todos"]', ['data']).slice(-1)[0]).toMatchObject({
      data: 2,
    });
  });

  it('lets a second client under the same name take its labels over, with a warning per label', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = new core.QueryClient();
    first.setQueryData(['todos'], 'first');
    stops.push(reportQueryClient(first, { identify: 'Queries' }));
    const second = new core.QueryClient();
    second.setQueryData(['todos'], 'second');
    stops.push(reportQueryClient(second, { identify: 'Queries' }));
    await untilSent();

    expect(reportsOf(requests, TODOS, ['data']).slice(-1)[0]).toEqual({ data: 'second' });
    // One warning for each label the second took over: every query's, and the mutations'
    expect(
      warn.mock.calls.map(
        ([message]) =>
          /two stores are reported as "(.*)" \(tanstackQuery/.exec(String(message))?.[1],
      ),
    ).toEqual(['Queries mutations', 'Queries ["todos"]']);
  });

  it('gives a label back to the first client when one of its queries changes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = new core.QueryClient();
    first.setQueryData(['todos'], 'first');
    stops.push(reportQueryClient(first, { identify: 'Queries' }));
    const second = new core.QueryClient();
    second.setQueryData(['todos'], 'second');
    stops.push(reportQueryClient(second, { identify: 'Queries' }));

    first.setQueryData(['todos'], 'first again');
    await untilSent();

    expect(reportsOf(requests, TODOS, ['data']).slice(-1)[0]).toMatchObject({
      data: 'first again',
      origin: 'setQueryData',
    });
  });
});
