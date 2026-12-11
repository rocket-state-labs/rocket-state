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
  runMutation,
  sentReports,
  sleep,
} from './adapters.tanstack-query.helpers';

const TODOS = 'Queries ["todos"]';
const MUTATIONS = 'Queries mutations';
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  core.onlineManager.setOnline(true);
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function reportedClient(options: Partial<Parameters<typeof reportQueryClient>[1]> = {}) {
  const client = new core.QueryClient();
  stops.push(reportQueryClient(client, { identify: 'Queries', ...options }));
  return client;
}

/** The value of the mutations' label in the last report of it. */
function lastMutations(requests: Parameters<typeof sentReports>[0]): Record<string, unknown> {
  return sentReports(requests)
    .filter((report) => report.label === MUTATIONS)
    .slice(-1)[0]?.value as Record<string, unknown>;
}

/**
 * The ids the cache gave its mutations, oldest first: a count from 1, but from the time the
 * cache was made in TanStack Query 5.31.0 to 5.62.9.
 */
function mutationIds(client: InstanceType<typeof core.QueryClient>): number[] {
  return client
    .getMutationCache()
    .getAll()
    .map((mutation) => mutation.mutationId);
}

describe('reportQueryClient: mutations', () => {
  it('reports a mutation whose `onSuccess` invalidates a query, in the order the library acts', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    let answers = 0;
    stops.push(observeQuery(client, { queryKey: ['todos'], queryFn: answerSoon(() => ++answers) }));
    await sleep(30);
    await untilSent();
    const before = sentReports(requests).length;
    await runMutation(
      client,
      {
        mutationKey: ['addTodo'],
        mutationFn: answerSoon(() => ({ id: 7 })),
        onSuccess: () => client.invalidateQueries({ queryKey: ['todos'] }),
      },
      { title: 'tea' },
    );
    await untilSent();

    // The mutation is a success only once the refetch its `onSuccess` returned is done
    const [mutationId] = mutationIds(client);
    const named = { mutationId, mutationKey: ['addTodo'] };
    expect(reportSteps(requests).slice(before)).toEqual([
      [MUTATIONS, { type: 'added', ...named }],
      [MUTATIONS, { type: 'pending', ...named }],
      [TODOS, { type: 'invalidate' }],
      [TODOS, { type: 'fetch' }],
      [TODOS, { type: 'success' }],
      [MUTATIONS, { type: 'success', ...named }],
    ]);
    expect(lastMutations(requests)).toEqual({
      [mutationId]: {
        mutationKey: ['addTodo'],
        status: 'success',
        isPaused: false,
        failureCount: 0,
        ...(isQueryCoreAtLeast('4.13.0') ? { failureReason: null } : {}),
        error: null,
        ...(isQueryCoreAtLeast('5.0.0') ? { submittedAt: expect.any(Number) } : {}),
        variables: { title: 'tea' },
        data: { id: 7 },
      },
    });
  });

  it('reports an optimistic update and its rollback as writes of the app, the mutation’s error last', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    client.setQueryData(['todos'], ['tea']);
    stops.push(
      observeQuery(client, {
        queryKey: ['todos'],
        queryFn: async () => ['tea'],
        staleTime: 60_000,
      }),
    );
    await untilSent();
    const before = sentReports(requests).length;
    await runMutation(
      client,
      {
        mutationFn: async () => {
          await sleep(5);
          throw new Error('Server said no');
        },
        onMutate: async (title: string) => {
          await client.cancelQueries({ queryKey: ['todos'] });
          const previous = client.getQueryData<string[]>(['todos']);
          client.setQueryData<string[]>(['todos'], (todos) => [...(todos ?? []), title]);
          return { previous };
        },
        onError: (_error: unknown, _title: string, context?: { previous?: string[] }) => {
          client.setQueryData(['todos'], context?.previous);
        },
      },
      'cake',
    );
    await untilSent();

    const [mutationId] = mutationIds(client);
    const named = { mutationId };
    expect(reportSteps(requests).slice(before)).toEqual([
      [MUTATIONS, { type: 'added', ...named }],
      [MUTATIONS, { type: 'pending', ...named }],
      [TODOS, { type: 'success' }, 'setQueryData'],
      // (`onMutate`'s result is kept on the mutation: a change of its state, shown as such)
      [MUTATIONS, { type: 'pending', ...named }],
      [TODOS, { type: 'success' }, 'setQueryData'],
      [MUTATIONS, { type: 'error', ...named }],
    ]);
    const mutation = lastMutations(requests)[mutationId] as Record<string, unknown>;
    expect(mutation.error).toBe('Error: Server said no');
    // `onMutate`'s result, most often a copy of the data before, is not sent
    expect(mutation).not.toHaveProperty('context');
  });

  it('holds the latest twenty mutations, the newest last', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    for (let number = 1; number <= 22; number += 1) {
      await runMutation(client, { mutationFn: async (value: number) => value }, number);
    }
    await untilSent();

    const shown = lastMutations(requests);
    const ids = mutationIds(client);
    expect(Object.keys(shown)).toEqual(ids.slice(2).map(String));
    expect(shown[ids[21]]).toMatchObject({ status: 'success', variables: 22, data: 22 });
  });

  it('reports a mutation that waits for the network as paused, then its continuation', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    core.onlineManager.setOnline(false);
    const settled = runMutation(client, { mutationFn: answerSoon(() => 'saved') }, 'draft');
    await sleep(5);
    const paused = lastMutations(requests);
    core.onlineManager.setOnline(true);
    await client.resumePausedMutations();
    await settled;
    await untilSent();

    const [mutationId] = mutationIds(client);
    expect(
      reportSteps(requests)
        .filter((step) => step[0] === MUTATIONS)
        .slice(1),
    ).toEqual([
      [MUTATIONS, { type: 'added', mutationId }],
      [MUTATIONS, { type: 'pending', mutationId }],
      [MUTATIONS, { type: 'pause', mutationId }],
      [MUTATIONS, { type: 'continue', mutationId }],
      [MUTATIONS, { type: 'success', mutationId }],
    ]);
    expect(paused[mutationId]).toMatchObject({
      status: 'pending',
      isPaused: true,
      variables: 'draft',
    });
  });

  it('reports a mutation’s scope, where it has one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    await runMutation(client, { mutationFn: async () => 1, scope: { id: 'todos' } }, undefined);
    await untilSent();

    expect(lastMutations(requests)[mutationIds(client)[0]]).toMatchObject({
      scope: { id: 'todos' },
    });
  });

  it('reports the mutations `shouldReportMutation` keeps, asking once per mutation', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const asked: unknown[] = [];
    const client = reportedClient({
      shouldReportMutation: (mutation) => {
        asked.push(mutation.mutationId);
        return (mutation.options.mutationKey as unknown[] | undefined)?.[0] !== 'login';
      },
    });
    await runMutation(
      client,
      { mutationKey: ['login'], mutationFn: async () => 'token' },
      {
        password: 'hunter2',
      },
    );
    await runMutation(client, { mutationKey: ['addTodo'], mutationFn: async () => 1 }, 'tea');
    await untilSent();

    const [loginId, addTodoId] = mutationIds(client);
    const named = { mutationId: addTodoId, mutationKey: ['addTodo'] };
    expect(asked).toEqual([loginId, addTodoId]);
    expect(reportSteps(requests).filter((step) => step[0] === MUTATIONS)).toEqual([
      [MUTATIONS, undefined],
      [MUTATIONS, { type: 'added', ...named }],
      [MUTATIONS, { type: 'pending', ...named }],
      [MUTATIONS, { type: 'success', ...named }],
    ]);
    expect(Object.keys(lastMutations(requests))).toEqual([String(addTodoId)]);
  });

  it('reports a mutation the cache removes, and leaves it out of the list', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    await runMutation(client, { mutationFn: async () => 1 }, undefined);
    const [mutationId] = mutationIds(client);
    client.getMutationCache().clear();
    await untilSent();

    expect(reportSteps(requests).slice(-1)[0]).toEqual([
      MUTATIONS,
      { type: 'removed', mutationId },
    ]);
    expect(lastMutations(requests)).toEqual({});
  });

  it('reports nothing more of a mutation the cache removed while it ran', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const client = reportedClient();
    const settled = runMutation(client, { mutationFn: answerSoon(() => 'saved') }, 'draft');
    const [mutation] = client.getMutationCache().getAll();
    client.getMutationCache().remove(mutation);
    await settled;
    await untilSent();

    expect(reportSteps(requests).slice(-1)[0]).toEqual([
      MUTATIONS,
      { type: 'removed', mutationId: mutation.mutationId },
    ]);
  });
});
