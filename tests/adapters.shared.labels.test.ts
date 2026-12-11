import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { liveReports } from '../src/adapters/sessions';
import type { AdapterSource } from '../src/types';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

/** Everything a test connected, so that none of it outlives the test. */
const connected: StateReport[] = [];

/** A piece of state of "another library": a box the test writes into. */
function connectBox(
  identify: string,
  value: unknown,
  whenLabelIsLive?: 'replace' | 'number',
  source: AdapterSource = 'zustand',
) {
  const box = { value, reads: 0 };
  const stateReport = reportState(
    source,
    identify,
    () => {
      box.reads += 1;
      return box.value;
    },
    whenLabelIsLive,
  );
  connected.push(stateReport);
  return { box, stateReport };
}

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a second report under a label that is live', () => {
  it('takes the label over: the server is told its value', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Cart', 'first');
    connectBox('Cart', 'second');
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual(['first', 'second']);
    expect(requests[0].batch.state).toEqual({ Cart: 'second' });
  });

  it('leaves the earlier one quiet for good: its changes are not reported', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const earlier = connectBox('Cart', 'first');
    connectBox('Cart', 'second');
    earlier.box.value = 'changed';
    earlier.stateReport.reportChange();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual(['first', 'second']);
  });

  it('tells a later session of the newer one only, and reads the earlier one no more', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    const earlier = connectBox('Cart', 'first');
    connectBox('Cart', 'second');
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Cart: 'second' });
    expect(earlier.box.reads).toBe(0);
  });

  it('lets the earlier one be stopped safely: nothing is sent, and the newer one stays live', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const earlier = connectBox('Cart', 'first');
    const newer = connectBox('Cart', 'second');
    earlier.stateReport.stopReporting();
    newer.box.value = 'third';
    newer.stateReport.reportChange();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual(['first', 'second', 'third']);
    expect(sentEvents(requests).some((event) => 'ended' in event)).toBe(false);
  });

  it('applies across libraries: the server keeps one value per label, whoever reports it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Session', 'from redux', 'replace', 'redux');
    connectBox('Session', 'from zustand', 'replace', 'zustand');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Session', 'zustand/Session']);
    expect(requests[0].batch.state).toEqual({ Session: 'from zustand' });
  });

  it('holds one report per label, however many stores are made under it', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const labelsBefore = liveReports.size;
    for (let store = 0; store < 50; store += 1) {
      connectBox('Made per request', store);
    }

    expect(liveReports.size).toBe(labelsBefore + 1);
  });

  it('is told to a session that starts later in the order of connection, the label taking the newer place', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    connectBox('Cart', 1);
    connectBox('User', 2);
    connectBox('Cart', 3);
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/User', 'zustand/Cart']);
  });

  it('tells a session of the newer report, once, when a report that is being read replaces one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    let hasReplaced = false;
    connected.push(
      reportState('zustand', 'First', () => {
        if (!hasReplaced) {
          hasReplaced = true;
          connectBox('Late', 'newer');
        }
        return 1;
      }),
    );
    const earlier = connectBox('Late', 'earlier');
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/First', 'zustand/Late']);
    expect(requests[0].batch.state).toEqual({ First: 1, Late: 'newer' });
    expect(earlier.box.reads).toBe(0);
  });
});

describe("a report numbered when its label is live ('number')", () => {
  it('takes the bare label when no live report holds it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Row', 1, 'number');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Row']);
  });

  it('is numbered from 2 while others under the label are live, and warns of nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Row', 'a', 'number');
    connectBox('Row', 'b', 'number');
    connectBox('Row', 'c', 'number');
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Row: 'a', 'Row#2': 'b', 'Row#3': 'c' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('reports and ends under the numbered label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Row', 'a', 'number');
    const second = connectBox('Row', 'b', 'number');
    second.box.value = 'changed';
    second.stateReport.reportChange();
    second.stateReport.stopReporting();
    await untilSent();

    expect(eventTypes(requests)).toEqual([
      'zustand/Row',
      'zustand/Row#2',
      'zustand/Row#2',
      'zustand/Row#2',
    ]);
    expect(sentEvents(requests)[3]).toMatchObject({ ended: true });
  });

  it('gives a freed number to the next report, the lowest first', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Row', 'a', 'number');
    const second = connectBox('Row', 'b', 'number');
    connectBox('Row', 'c', 'number');
    second.stateReport.stopReporting();
    connectBox('Row', 'd', 'number');
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Row: 'a', 'Row#2': 'd', 'Row#3': 'c' });
  });

  it('gives the bare label back once its holder stopped, and keeps the numbers of the others', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = connectBox('Row', 'a', 'number');
    connectBox('Row', 'b', 'number');
    first.stateReport.stopReporting();
    connectBox('Row', 'c', 'number');
    await untilSent();

    expect(requests[0].batch.state).toEqual({ 'Row#2': 'b', Row: 'c' });
  });

  it('is numbered when the bare label is held by a report of another library', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Count', 'redux', 'replace', 'redux');
    connectBox('Count', 'hook', 'number', 'useState');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Count', 'useState/Count#2']);
  });
});
