import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { answerSoon, core, observeQuery, runMutation } from './adapters.tanstack-query.helpers';

/**
 * The whole way: the adapter's reports cross a real connection to a real server, and a
 * client reads them with the tools a coding agent has.
 */

const TODOS = 'Queries ["todos",1]';
let server: McpServerUnderTest;
const stops: Array<() => void> = [];

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  await server.stop();
});

type Listed = Array<Record<string, unknown>>;

async function startReporting(options: { trackCalls?: boolean } = {}) {
  rocketStateMcp.enable({ name: 'Todos app', port: server.port });
  const client = new core.QueryClient();
  stops.push(reportQueryClient(client, { identify: 'Queries', ...options }));
  let answers = 0;
  stops.push(
    observeQuery(client, {
      queryKey: ['todos', 1],
      queryFn: answerSoon(() => [{ id: 1, title: `tea ${++answers}` }]),
    }),
  );
  return client;
}

describe('an app reporting a TanStack Query client to the MCP server', () => {
  it('lets an agent find a query by its key, wait for its success and read it by its label', async () => {
    await startReporting();
    const success = await server.callTool('wait_for_event', {
      since: '0-0',
      label: TODOS,
      action: 'success',
      timeoutMs: 10_000,
    });
    const found = await server.callTool('find_in_state', { text: 'todos' });
    const read = await server.callTool('get_state', { path: `${TODOS}.data[0].title` });
    const quoted = await server.callTool('get_state', {
      path: `${JSON.stringify([TODOS])}.state`,
    });

    expect((success.events as Listed).map((event) => event.type)).toEqual([
      `tanstackQuery/${TODOS}`,
    ]);
    expect((found.matches as Listed).map((match) => match.path)).toContain(
      '["Queries [\\"todos\\",1]"].queryKey[0]',
    );
    expect(read.state).toBe('tea 1');
    expect(quoted.state).toBe('stale');
  });

  it('shows a mutation whose success invalidated the query, in the order it happened', async () => {
    const client = await startReporting();
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      action: 'success',
      timeoutMs: 10_000,
    });
    await runMutation(
      client,
      {
        mutationKey: ['addTodo'],
        mutationFn: answerSoon(() => ({ id: 2 })),
        onSuccess: () => client.invalidateQueries({ queryKey: ['todos'] }),
      },
      { title: 'cake' },
    );
    await server.callTool('wait_for_event', {
      since: cursor,
      label: 'Queries mutations',
      action: 'success',
      timeoutMs: 10_000,
    });
    const listed = await server.callTool('list_events', { since: cursor });

    expect((listed.events as Listed).map((event) => [event.type, event.action])).toEqual([
      [
        'tanstackQuery/Queries mutations',
        { type: 'added', mutationId: expect.any(Number), mutationKey: ['addTodo'] },
      ],
      [
        'tanstackQuery/Queries mutations',
        { type: 'pending', mutationId: expect.any(Number), mutationKey: ['addTodo'] },
      ],
      [`tanstackQuery/${TODOS}`, { type: 'invalidate' }],
      [`tanstackQuery/${TODOS}`, { type: 'fetch' }],
      [`tanstackQuery/${TODOS}`, { type: 'success' }],
      [
        'tanstackQuery/Queries mutations',
        { type: 'success', mutationId: expect.any(Number), mutationKey: ['addTodo'] },
      ],
    ]);
  });

  it('shows an `invalidateQueries` that matched nothing as one event, with `trackCalls`', async () => {
    const client = await startReporting({ trackCalls: true });
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      action: 'success',
      timeoutMs: 10_000,
    });
    await client.invalidateQueries({ queryKey: ['todo'] });
    const waited = await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const detail = await server.callTool('get_event', {
      id: (waited.events as Listed)[0].id,
    });

    expect((waited.events as Listed).map((event) => [event.type, event.action])).toEqual([
      ['tanstackQuery/Queries calls', { type: 'invalidateQueries', matched: 0 }],
    ]);
    expect(detail.changes).toEqual([
      {
        path: 'Queries calls[0]',
        after: { method: 'invalidateQueries', filters: { queryKey: ['todo'] }, matched: 0 },
      },
    ]);
  });

  it('shows the label of a removed query as ended', async () => {
    const client = await startReporting();
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      action: 'success',
      timeoutMs: 10_000,
    });
    client.removeQueries({ queryKey: ['todos'] });
    const ended = await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
    const read = await server.callTool('get_state', { path: `${TODOS}.data` });

    expect((ended.events as Listed).map((event) => [event.type, event.ended])).toEqual([
      [`tanstackQuery/${TODOS}`, true],
    ]);
    expect(String(read.ended)).toContain(`"${TODOS}" ended at event`);
  });
});
