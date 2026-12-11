import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { broadcast, rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * What an agent sees of a redacted value, through a real connection to a real server: the
 * tag, wherever it asks, and never the secret's text, which never left the app.
 */

const REDACTED = { __type: 'Redacted' };
const SECRETS = ['hunter2-first', 'hunter2-second', 'sk-live-xyz', 'r-token-1'];

let server: McpServerUnderTest;
let stateReport: StateReport | undefined;

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  stateReport?.stopReporting();
  rocketStateMcp.disable();
  await server.stop();
});

/** A store that signs a user in, then changes the user and the password, then broadcasts. */
async function signInAndChangePassword(): Promise<string> {
  const box = {
    value: { user: 'ada', password: 'hunter2-first', profile: { apiKey: 'sk-live-xyz' } },
  };
  rocketStateMcp.enable({ port: server.port });
  stateReport = reportState('zustand', 'Auth', () => box.value);
  await server.callTool('wait_for_event', { since: '0-0', match: 'zustand/Auth' });
  const { cursor } = await server.callTool('get_state');
  box.value = { ...box.value, user: 'grace', password: 'hunter2-second' };
  stateReport.reportChange({ type: 'changePassword', password: 'hunter2-second' });
  broadcast('signed in', { refresh_token: 'r-token-1' });
  await server.callTool('wait_for_event', { since: cursor, match: 'broadcast/signed in' });
  return cursor as string;
}

describe('a redacted value, as an agent reads it', () => {
  it('is the tag in get_state', async () => {
    await signInAndChangePassword();

    expect((await server.callTool('get_state', { path: 'Auth' })).state).toEqual({
      user: 'grace',
      password: REDACTED,
      profile: { apiKey: REDACTED },
    });
  });

  it('is the tag in get_event, in the action and in the value', async () => {
    const cursor = await signInAndChangePassword();
    const listed = await server.callTool('list_events', { since: cursor });
    const [change, broadcastEvent] = listed.events as Array<{ id: number }>;
    const detail = await server.callTool('get_event', { id: change.id, include: 'value' });

    expect(detail.action).toEqual({ type: 'changePassword', password: REDACTED });
    expect(detail.value).toMatchObject({ password: REDACTED });
    expect((await server.callTool('get_event', { id: broadcastEvent.id })).action).toEqual({
      refresh_token: REDACTED,
    });
  });

  it('is no change when one redacted value follows another: the server cannot tell them apart', async () => {
    const cursor = await signInAndChangePassword();
    const listed = await server.callTool('list_events', { since: cursor });
    const [change] = listed.events as Array<{ id: number }>;
    const detail = await server.callTool('get_event', { id: change.id });

    expect(detail.changes).toEqual([{ path: 'Auth.user', before: 'ada', after: 'grace' }]);
  });

  it('is found by its key in find_in_state, and shows the tag', async () => {
    await signInAndChangePassword();
    const found = await server.callTool('find_in_state', { text: 'password' });

    expect(found.matches).toEqual([{ path: 'Auth.password', on: 'key', value: REDACTED }]);
  });

  it('is never found by the text of the secret, which never reached the server', async () => {
    await signInAndChangePassword();

    for (const secret of SECRETS) {
      expect((await server.callTool('find_in_state', { text: secret })).matches).toEqual([]);
    }
  });

  it('leaves no trace of a secret in anything the tools return', async () => {
    const cursor = await signInAndChangePassword();
    const listed = await server.callTool('list_events', { since: '0-0', detail: 'changes' });
    const details = await Promise.all(
      (listed.events as Array<{ id: number }>).map((event) =>
        server.callTool('get_event', { id: event.id, include: 'value' }),
      ),
    );
    const everything = JSON.stringify([
      listed,
      details,
      await server.callTool('get_state'),
      await server.callTool('status'),
      await server.callTool('find_in_state', { pattern: '.' }),
      await server.callTool('wait_for_event', { since: cursor }),
    ]);

    expect(SECRETS.filter((secret) => everything.includes(secret))).toEqual([]);
    expect(everything).toContain('Redacted');
  });
});
