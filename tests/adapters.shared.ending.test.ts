import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { rocketStateReduxDevTools } from '../src/devtools';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

/** Everything a test connected, so that none of it outlives the test. */
const connected: StateReport[] = [];

function connect(identify: string, readValue: () => unknown = () => 1): StateReport {
  const stateReport = reportState('zustand', identify, readValue);
  connected.push(stateReport);
  return stateReport;
}

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
});

describe('a report that is stopped while a session is on', () => {
  it('tells the server its label ended, with no value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect('Cart').stopReporting();
    await untilSent();

    const [, ending] = sentEvents(requests);
    expect(ending).toMatchObject({ source: 'zustand', identify: 'Cart', ended: true });
    expect('value' in ending).toBe(false);
  });

  it('tells it once however often it is stopped', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const stateReport = connect('Cart');
    stateReport.stopReporting();
    stateReport.stopReporting();
    await untilSent();

    expect(sentEvents(requests).filter((event) => 'ended' in event)).toHaveLength(1);
  });

  it('tells the session the bridge started as well', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    connect('Cart').stopReporting();
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({ identify: 'Cart', ended: true });
  });

  it('leaves out the ending of a label that `except` leaves out', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ except: ['Secrets'] });
    connect('Secrets').stopReporting();
    connect('Cart');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart']);
  });
});

describe('a report that is stopped while no session is on', () => {
  it('sends nothing, and is not told to a session that starts later', async () => {
    const requests = captureRequests();
    connect('Cart').stopReporting();
    connect('User');
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/User']);
    expect(requests[0].batch.state).toEqual({ User: 1 });
  });

  it('sends nothing either when it is stopped after a session ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const stateReport = connect('Cart');
    await untilSent();
    rocketStateMcp.disable();
    stateReport.stopReporting();
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart']);
  });
});

describe('the session-start replay and reports that end meanwhile', () => {
  it('does not tell a session of a report stopped while the others are being read', async () => {
    const requests = captureRequests();
    let second: StateReport | undefined;
    connect('First', () => {
      second?.stopReporting();
      return 1;
    });
    second = connect('Second');
    rocketStateMcp.enable();
    await untilSent();

    // (Nor of its ending: it never heard of it)
    expect(eventTypes(requests)).toEqual(['zustand/First']);
    expect(requests[0].batch.state).toEqual({ First: 1 });
  });
});
