import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, restorePods } from '../src';
import { rocketStateMcp } from '../src/adapters';
import { reportState } from '../src/adapters/reportedState';
import { rocketStateReduxDevTools } from '../src/devtools';
import { toRedactedKeyTest } from '../src/devtools/redaction';
import { toWireJson } from '../src/devtools/wireJson';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

afterEach(() => {
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  restorePods();
});

describe('a promise on the wire', () => {
  it('is written as a tag, not as an empty object', () => {
    expect(JSON.parse(toWireJson(Promise.resolve(1)))).toEqual({ __type: 'Promise' });
  });

  it('is tagged where it is held, and what is beside it is written as before', () => {
    const state = { user: new Promise(() => {}), items: [Promise.resolve('tea'), 2] };

    expect(JSON.parse(toWireJson(state))).toEqual({
      user: { __type: 'Promise' },
      items: [{ __type: 'Promise' }, 2],
    });
  });

  it('is tagged whether it is pending, resolved or rejected, and no rejection is touched', async () => {
    const rejected = Promise.reject(new Error('offline'));
    rejected.catch(() => {});

    expect(JSON.parse(toWireJson([rejected, new Promise(() => {})]))).toEqual([
      { __type: 'Promise' },
      { __type: 'Promise' },
    ]);
    await expect(rejected).rejects.toThrow('offline');
  });

  it('is a tag of whatever realm or subclass it is', () => {
    class Request extends Promise<number> {}
    const ofAnotherRealm = runInNewContext('Promise.resolve(1)') as Promise<number>;

    expect(JSON.parse(toWireJson([Request.resolve(1), ofAnotherRealm]))).toEqual([
      { __type: 'Promise' },
      { __type: 'Promise' },
    ]);
  });

  it('carries the status and the value that React’s use() wrote on a fulfilled promise', () => {
    const fulfilled = Object.assign(Promise.resolve(42), { status: 'fulfilled', value: 42 });

    expect(JSON.parse(toWireJson(fulfilled))).toEqual({
      __type: 'Promise',
      value: { status: 'fulfilled', value: 42 },
    });
  });

  it('carries the status and the reason written on a rejected promise', () => {
    const failure = new Error('offline');
    const rejected = Object.assign(Promise.reject(failure), {
      status: 'rejected',
      reason: failure,
    });
    rejected.catch(() => {});

    expect(JSON.parse(toWireJson(rejected))).toEqual({
      __type: 'Promise',
      value: { status: 'rejected', reason: { __type: 'Error', value: 'Error: offline' } },
    });
  });

  it('carries the status alone while the promise written on is pending', () => {
    const pending = Object.assign(new Promise(() => {}), { status: 'pending' });

    expect(JSON.parse(toWireJson(pending))).toEqual({
      __type: 'Promise',
      value: { status: 'pending' },
    });
  });

  it('writes the value it carries as any value is written, a secret’s key redacted', () => {
    const fulfilled = Object.assign(Promise.resolve(), {
      status: 'fulfilled',
      value: { user: 'ada', accessToken: 'eyJ.secret', joined: new Date(0) },
    });

    expect(JSON.parse(toWireJson(fulfilled, toRedactedKeyTest(undefined)))).toEqual({
      __type: 'Promise',
      value: {
        status: 'fulfilled',
        value: {
          user: 'ada',
          accessToken: { __type: 'Redacted' },
          joined: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
        },
      },
    });
  });

  it('is a bare tag when its status is none of the three React and Valtio write', () => {
    const marked = Object.assign(Promise.resolve(1), { status: 'done', value: 1 });

    expect(JSON.parse(toWireJson(marked))).toEqual({ __type: 'Promise' });
  });

  it('leaves an object that only has a `then` as the object it is', () => {
    expect(JSON.parse(toWireJson({ then: 1, value: 2 }))).toEqual({ then: 1, value: 2 });
  });

  it('is what the server is told a pod holds', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const request$ = pod<{ pending: Promise<number> | null }>(
      { pending: null },
      { identify: 'Request' },
    );
    request$.pending.set(Promise.resolve(1));
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({ pending: { __type: 'Promise' } });
  });

  it('is what the server is told a store of another library holds', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const stateReport = reportState('valtio', 'Session', () => ({ user: new Promise(() => {}) }));
    await untilSent();
    stateReport.stopReporting();

    expect(requests[0].batch.state).toEqual({ Session: { user: { __type: 'Promise' } } });
  });
});
