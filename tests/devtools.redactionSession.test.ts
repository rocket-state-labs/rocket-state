import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, restorePods, satellite } from '../src';
import { broadcast as broadcastOfAdapters, rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import {
  broadcast as broadcastOfBridge,
  defaultRedactedKeys,
  rocketStateReduxDevTools,
} from '../src/devtools';
import type { WireBatch } from '../src/mcp/wire';
import { reducerPod } from '../src/reducer';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * Redaction as the server meets it: through either switch, in every place a value
 * leaves the app, and in the whole state the sender sends again.
 */

const REDACTED = { __type: 'Redacted' };

const connected: StateReport[] = [];

/** A store of "another library" that holds a signed-in user. */
function connectAuthStore(redactedValue = 'eyJ.secret') {
  const box = { value: { user: 'ada', accessToken: redactedValue } };
  const stateReport = reportState('zustand', 'Auth', () => box.value);
  connected.push(stateReport);
  return { box, stateReport };
}

/** Requests the sender made, answered `409` (the server wants the state) the second time. */
function captureWithStateWanted(): WireBatch[] {
  const batches: WireBatch[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    batches.push(JSON.parse(init.body) as WireBatch);
    return batches.length === 2 ? { ok: false, status: 409 } : { ok: true, status: 204 };
  });
  return batches;
}

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  restorePods();
});

describe('redaction through rocketStateMcp', () => {
  it('redacts a store’s state as it is first reported', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectAuthStore();
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ user: 'ada', accessToken: REDACTED });
  });

  it('redacts the value of a change, and the action that made it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { box, stateReport } = connectAuthStore();
    box.value = { user: 'grace', accessToken: 'eyJ.other' };
    stateReport.reportChange({ type: 'signIn', password: 'hunter2', email: 'g@example.com' });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: { user: 'grace', accessToken: REDACTED },
      action: { type: 'signIn', password: REDACTED, email: 'g@example.com' },
    });
  });

  it('redacts the payload of a broadcast()', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    broadcastOfAdapters('signed in', { userId: 7, refresh_token: 'r-1' });
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual({ userId: 7, refresh_token: REDACTED });
  });

  it('redacts the whole state it sends again when the server asks for it', async () => {
    const batches = captureWithStateWanted();
    rocketStateMcp.enable();
    const { box, stateReport } = connectAuthStore();
    await untilSent();
    box.value = { user: 'grace', accessToken: 'eyJ.other' };
    stateReport.reportChange();
    await untilSent();

    expect(batches[2].state).toEqual({ Auth: { user: 'grace', accessToken: REDACTED } });
    expect(JSON.stringify(batches)).not.toContain('eyJ');
  });

  it('sends every value when redact is false', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ redact: false });
    connectAuthStore();
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ user: 'ada', accessToken: 'eyJ.secret' });
  });

  it('redacts the keys of the list it is given instead of the default ones', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ redact: ['user'] });
    connectAuthStore();
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ user: REDACTED, accessToken: 'eyJ.secret' });
  });

  it('redacts with the session that is on when it joins the bridge’s, whatever it is given', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    rocketStateMcp.enable({ redact: false });
    connectAuthStore();
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ user: 'ada', accessToken: REDACTED });
  });

  it('never redacts a label, though the label matches', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connected.push(reportState('zustand', 'Password', () => 'hunter2'));
    await untilSent();

    expect(sentEvents(requests)[0]).toMatchObject({ identify: 'Password', value: 'hunter2' });
    expect(requests[0].batch.state).toEqual({ Password: 'hunter2' });
  });
});

describe('redaction through the DevTools bridge', () => {
  it('redacts a pod’s value', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const session$ = pod({ user: '', apiKey: '' }, { identify: 'Session' });
    session$.set({ user: 'ada', apiKey: 'sk-123' });
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ user: 'ada', apiKey: REDACTED });
  });

  it('redacts a dispatched action', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    type SignIn = { type: 'signIn'; email: string; password: string };
    const account$ = reducerPod(
      (state: { email: string }, action: SignIn) => ({ email: action.email }),
      { email: '' },
      { identify: 'Account' },
    );
    account$.dispatch((type) => ({ type: type.signIn, email: 'ada@example.com', password: 'x1' }));
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual({
      type: 'signIn',
      email: 'ada@example.com',
      password: REDACTED,
    });
  });

  it('redacts the payload of the bridge’s broadcast()', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    broadcastOfBridge('signed in', { headers: { Authorization: 'Bearer abc' } });
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual({ headers: { Authorization: REDACTED } });
  });

  it('redacts the whole state it sends again when the server asks for it', async () => {
    const batches = captureWithStateWanted();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const session$ = pod({ user: 'ada', password: 'a' }, { identify: 'Session' });
    session$.password.set('b');
    await untilSent();
    session$.password.set('c');
    await untilSent();

    expect(batches[2].state).toEqual({ Session: { user: 'ada', password: REDACTED } });
  });

  it('never redacts the path of a trigger, though a step of it matches', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const auth$ = pod({ token: 'a' }, { identify: 'Auth' });
    const [stop] = satellite(
      () => {
        auth$.token.get();
      },
      { identify: 'Watch token' },
    );
    auth$.token.set('b');
    await untilSent();
    stop();

    const reaction = sentEvents(requests).find(
      (event) => event.source === 'satellite' && event.triggeredBy?.length,
    );
    expect(reaction?.triggeredBy).toEqual(['Auth.token']);
  });

  it('sends every value when redact is false', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: { redact: false } });
    const session$ = pod({ password: '' }, { identify: 'Session' });
    session$.password.set('hunter2');
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ password: 'hunter2' });
  });

  it('adds keys to the default list when the list is spread into redact', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: { redact: [...defaultRedactedKeys, 'iban'] } });
    const payment$ = pod({ iban: '', password: '' }, { identify: 'Payment' });
    payment$.set({ iban: 'DE00', password: 'x' });
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ iban: REDACTED, password: REDACTED });
  });
});
