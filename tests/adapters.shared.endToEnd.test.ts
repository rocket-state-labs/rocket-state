import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { reportErrors, reportStore, rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * What a coding agent sees of labels that are shared, numbered and described, across a
 * real connection to a real server.
 */

let server: McpServerUnderTest;
const connected: StateReport[] = [];
const stops: Array<() => void> = [];

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  await server.stop();
});

describe('labels as a coding agent reads them', () => {
  it('shows each live instance of one hook under a label of its own', async () => {
    rocketStateMcp.enable({ port: server.port });
    for (const value of ['first', 'second', 'third']) {
      connected.push(reportState('useState', 'Row', () => value, 'number'));
    }
    await server.callTool('wait_for_event', { since: '0-0', match: 'useState/Row#3' });

    expect((await server.callTool('get_state')).state).toEqual({
      Row: 'first',
      'Row#2': 'second',
      'Row#3': 'third',
    });
  });

  it('shows the cause `describeChange` reads from what the library tells its listener', async () => {
    rocketStateMcp.enable({ port: server.port });
    let queries = 0;
    let notify = (_cacheEvent: { type: string }) => {};
    stops.push(
      reportStore(
        (listener: (cacheEvent: { type: string }) => void) => {
          notify = listener;
          return () => {};
        },
        () => ({ queries }),
        { identify: 'Queries', describeChange: (cacheEvent) => ({ action: cacheEvent }) },
      ),
    );
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      match: 'store/Queries',
    });
    queries = 1;
    notify({ type: 'added' });
    const waited = await server.callTool('wait_for_event', { since: cursor });
    const [event] = waited.events as Array<{ id: number }>;

    expect(await server.callTool('get_event', { id: event.id })).toMatchObject({
      action: { type: 'added' },
      changes: [{ path: 'Queries.queries', before: 0, after: 1 }],
    });
  });

  it('shows a stopped store no more in the state an agent reads, and says its label ended', async () => {
    rocketStateMcp.enable({ port: server.port });
    const stop = reportStore(
      () => () => {},
      () => ({ items: 2 }),
      { identify: 'Cart' },
    );
    connected.push(reportState('useState', 'Filter', () => 'all'));
    const { cursor } = await server.callTool('wait_for_event', {
      since: '0-0',
      match: 'useState/Filter',
    });
    stop();
    const waited = await server.callTool('wait_for_event', { since: cursor });

    expect(waited.events).toEqual([expect.objectContaining({ type: 'store/Cart', ended: true })]);
    expect((await server.callTool('get_state')).state).toEqual({ Filter: 'all' });
    expect((await server.callTool('status')).labels).toContainEqual(
      expect.objectContaining({ label: 'Cart', ended: expect.stringMatching(/^at event \d+/) }),
    );
  });

  it('wakes an agent waiting for errors when the app throws and nothing catches it', async () => {
    rocketStateMcp.enable({ port: server.port });
    stops.push(reportErrors());
    // (A cursor from before the session: it starts with this test)
    const waiting = server.callTool('wait_for_event', { since: '0-0', error: true });
    process.emit('uncaughtExceptionMonitor', new RangeError('Too far'), 'uncaughtException');

    expect((await waiting).events).toEqual([
      expect.objectContaining({
        type: 'error/uncaught',
        action: { message: 'Too far', name: 'RangeError' },
        error: 'RangeError: Too far',
      }),
    ]);
  });
});
