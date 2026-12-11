import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, restorePods } from '../src';
import { rocketStateMcp } from '../src/adapters';
import { isSessionOn, reportState, type StateReport } from '../src/adapters/reportedState';
import { rocketStateReduxDevTools } from '../src/devtools';
import {
  captureRequests,
  eventTypes,
  sentEvents,
  sessionIds,
  untilSent,
} from './helpers/mcpRequests';

/** Everything a test connected, so that none of it outlives the test. */
const connected: StateReport[] = [];

/** A piece of state of "another library": a box the test writes into. */
function connectBox<Value>(identify: string, initialValue: Value) {
  const box = { value: initialValue };
  const stateReport = reportState('zustand', identify, () => box.value);
  connected.push(stateReport);
  return { box, stateReport };
}

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  restorePods();
});

describe('rocketStateMcp', () => {
  it('reports to this machine and the default port, under the name it is given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ name: 'Shop' });
    await untilSent();

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe('http://127.0.0.1:7717/events');
    expect(requests[0].batch.session.name).toBe('Shop');
  });

  it('is named "Rocket State" and sends to the given host and port when told where the server is', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ host: 'devbox.test', port: 8123 });
    await untilSent();

    expect(requests[0].url).toBe('http://devbox.test:8123/events');
    expect(requests[0].batch.session.name).toBe('Rocket State');
  });

  it('says whether a session is on', () => {
    captureRequests();
    expect(rocketStateMcp.isEnabled()).toBe(false);
    rocketStateMcp.enable();
    expect(rocketStateMcp.isEnabled()).toBe(true);
    rocketStateMcp.disable();
    expect(rocketStateMcp.isEnabled()).toBe(false);
  });

  it('starts one session however often it is enabled', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    rocketStateMcp.enable({ name: 'Another name' });
    const { box, stateReport } = connectBox('Cart', { items: 0 });
    box.value = { items: 1 };
    stateReport.reportChange();
    await untilSent();

    expect(sessionIds(requests)).toHaveLength(1);
    expect(requests[0].batch.session.name).toBe('Rocket State');
  });

  it('sends nothing after it is disabled', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { box, stateReport } = connectBox('Cart', { items: 0 });
    await untilSent();
    rocketStateMcp.disable();
    box.value = { items: 1 };
    stateReport.reportChange();
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('does nothing when it is disabled without having been enabled', () => {
    expect(() => rocketStateMcp.disable()).not.toThrow();
    expect(rocketStateMcp.isEnabled()).toBe(false);
  });

  it('leaves out what `except` names and sends only what `only` names', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ except: ['Secrets'] });
    connectBox('Cart', 1);
    connectBox('Secrets', 2);
    await untilSent();
    rocketStateMcp.disable();
    rocketStateMcp.enable({ only: ['Secrets'] });
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart', 'zustand/Secrets']);
    expect(Object.keys(requests[0].batch.state ?? {})).toEqual(['Cart']);
    expect(Object.keys(requests[1].batch.state ?? {})).toEqual(['Secrets']);
  });

  it('refuses `only` and `except` together, and starts no session', () => {
    captureRequests();
    const bothGiven = { only: ['Cart'], except: ['Secrets'] } as never;

    expect(() => rocketStateMcp.enable(bothGiven)).toThrow(/"only" or "except"/);
    expect(rocketStateMcp.isEnabled()).toBe(false);
  });
});

describe('a piece of state an adapter reports', () => {
  it('reports what it holds as it is connected, as the state of its label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Cart', { items: 2 });
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([
      { source: 'zustand', identify: 'Cart', value: { items: 2 } },
    ]);
    expect(requests[0].batch.state).toEqual({ Cart: { items: 2 } });
  });

  it('reports every change with the value the store holds then', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { box, stateReport } = connectBox('Cart', { items: 0 });
    box.value = { items: 1 };
    stateReport.reportChange();
    box.value = { items: 2 };
    stateReport.reportChange();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: 0 },
      { items: 1 },
      { items: 2 },
    ]);
  });

  it('writes a value down as it is reported, so a store that changes it in place later does not change the report', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { box, stateReport } = connectBox('Cart', { items: [1] });
    box.value.items.push(2);
    stateReport.reportChange();
    box.value.items.push(3);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [1] },
      { items: [1, 2] },
    ]);
  });

  it('carries the action the library names, and where the write came from', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { stateReport } = connectBox('Cart', 0);
    stateReport.reportChange({ type: 'cart/added', id: 7 }, 'AddButton');
    stateReport.reportChange({ type: 'cart/cleared' });
    await untilSent();

    const [, added, cleared] = sentEvents(requests);
    expect(added).toMatchObject({ action: { type: 'cart/added', id: 7 }, origin: 'AddButton' });
    expect(cleared.action).toEqual({ type: 'cart/cleared' });
    expect('origin' in cleared).toBe(false);
  });

  it('reports nothing while no session is on, and costs the store nothing but a call', () => {
    const requests = captureRequests();
    const { stateReport } = connectBox('Cart', 0);

    expect(() => stateReport.reportChange()).not.toThrow();
    expect(requests).toHaveLength(0);
  });

  it('is told to a session that starts after it was connected, with what it holds then', async () => {
    const requests = captureRequests();
    const { box } = connectBox('Cart', { items: 0 });
    connectBox('User', { name: 'Ada' });
    box.value = { items: 5 };
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Cart: { items: 5 }, User: { name: 'Ada' } });
    expect(eventTypes(requests)).toEqual(['zustand/Cart', 'zustand/User']);
  });

  it('is told again to the next session, after the switch was turned off and on', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Cart', { items: 1 });
    await untilSent();
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    await untilSent();

    expect(sessionIds(requests)).toHaveLength(2);
    expect(requests[1].batch.state).toEqual({ Cart: { items: 1 } });
  });

  it('reports no more once it is stopped, to this session or the next, but that its label ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { stateReport } = connectBox('Cart', 0);
    await untilSent();
    stateReport.stopReporting();
    stateReport.reportChange();
    await untilSent();
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart', 'zustand/Cart']);
    expect(sentEvents(requests)[1]).toMatchObject({ ended: true });
    expect(requests[2].batch.state).toEqual({});
  });

  it('reports nothing, and throws nothing, when the store cannot be read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let isBroken = false;
    const stateReport = reportState('mobx', 'Cart', () => {
      if (isBroken) {
        throw new Error('the store was disposed');
      }
      return 1;
    });
    connected.push(stateReport);
    isBroken = true;

    expect(() => stateReport.reportChange()).not.toThrow();
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('writes a value JSON cannot hold as a tag, as a pod is written', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Visits', new Map([['home', 2]]));
    connectBox('Nothing yet', undefined);
    await untilSent();

    expect(requests[0].batch.state).toEqual({
      Visits: { __type: 'Map', value: [['home', 2]] },
      'Nothing yet': { __type: 'Undefined' },
    });
  });
});

describe('one session for pods and adapters', () => {
  it("reports a pod and another library's store to the session the bridge started", async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ name: 'Shop', mcp: {} });
    const cart$ = pod({ items: 0 }, { identify: 'Cart' });
    const { box, stateReport } = connectBox('Session', { user: 'ada' });
    cart$.items.set(1);
    box.value = { user: 'grace' };
    stateReport.reportChange();
    await untilSent();

    expect(sessionIds(requests)).toHaveLength(1);
    expect(requests[0].batch.session.name).toBe('Shop');
    // (A pod is reported at its first write, a store as it is connected)
    expect(eventTypes(requests)).toEqual(['zustand/Session', 'pod/Cart', 'zustand/Session']);
    expect(requests[0].batch.state).toEqual({ Cart: { items: 1 }, Session: { user: 'grace' } });
  });

  it('joins the session the bridge started when the switch is enabled as well, and leaves it on when disabled', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    rocketStateMcp.enable({ name: 'Ignored' });
    const cart$ = pod({ items: 0 }, { identify: 'Cart' });
    rocketStateMcp.disable();
    cart$.items.set(1);
    await untilSent();

    expect(rocketStateMcp.isEnabled()).toBe(true);
    expect(sessionIds(requests)).toHaveLength(1);
    expect(eventTypes(requests)).toEqual(['pod/Cart']);
  });

  it("tells the bridge's session what every connected store holds as it starts", async () => {
    const requests = captureRequests();
    const { box, stateReport } = connectBox('Cart', { items: 0 });
    connectBox('User', { name: 'Ada' });
    rocketStateReduxDevTools.enable({ mcp: {} });
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Cart: { items: 0 }, User: { name: 'Ada' } });
    box.value = { items: 1 };
    stateReport.reportChange({ type: 'cart/added' });
    await untilSent();
    expect(sentEvents(requests)).toMatchObject([
      { identify: 'Cart', value: { items: 0 } },
      { identify: 'User', value: { name: 'Ada' } },
      { identify: 'Cart', value: { items: 1 }, action: { type: 'cart/added' } },
    ]);
  });

  it('keeps showing the stores when the bridge replaces the session the switch started', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectBox('Cart', { items: 1 });
    await untilSent();
    rocketStateReduxDevTools.enable({ mcp: {} });
    pod({ count: 0 }, { identify: 'Counter' }).count.set(1);
    await untilSent();

    expect(sessionIds(requests)).toHaveLength(2);
    expect(requests[requests.length - 1].batch.state).toEqual({
      Cart: { items: 1 },
      Counter: { count: 1 },
    });
  });

  it('tells a session of a store that is connected while another is being read, once', async () => {
    const requests = captureRequests();
    let hasConnectedLate = false;
    connected.push(
      reportState('zustand', 'First', () => {
        if (!hasConnectedLate) {
          hasConnectedLate = true;
          connectBox('Late', 2);
        }
        return 1;
      }),
    );
    rocketStateMcp.enable();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/First', 'zustand/Late']);
  });

  it('ends with the bridge a session the switch only joined', () => {
    captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    rocketStateMcp.enable();
    rocketStateReduxDevTools.disable();

    expect(rocketStateMcp.isEnabled()).toBe(false);
  });

  it('starts a new session for a pods-only app each time the bridge is enabled, as before', async () => {
    const requests = captureRequests();
    const counter$ = pod({ count: 0 }, { identify: 'Counter' });
    for (let round = 1; round <= 3; round += 1) {
      rocketStateReduxDevTools.enable({ mcp: {} });
      counter$.count.set(round);
      await untilSent();
      rocketStateReduxDevTools.disable();
      counter$.count.set(round * 10);
      await untilSent();
    }

    expect(sessionIds(requests)).toHaveLength(3);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { count: 1 },
      { count: 2 },
      { count: 3 },
    ]);
  });

  it("lets the bridge's session replace the one the switch started, and reports to the new one", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ name: 'Adapters only' });
    const { box, stateReport } = connectBox('Cart', { items: 0 });
    await untilSent();
    rocketStateReduxDevTools.enable({ name: 'With pods', mcp: {} });
    // (Not this switch's session any more: disabling it must leave the bridge's on)
    rocketStateMcp.disable();
    box.value = { items: 1 };
    stateReport.reportChange();
    await untilSent();

    expect(rocketStateMcp.isEnabled()).toBe(true);
    expect(requests.map((request) => request.batch.session.name)).toEqual([
      'Adapters only',
      'With pods',
    ]);
    expect(requests[1].batch.state).toEqual({ Cart: { items: 1 } });
  });

  it('tells an adapter whether a session is on, whichever switch started it', () => {
    captureRequests();
    expect(isSessionOn()).toBe(false);
    rocketStateMcp.enable();
    expect(isSessionOn()).toBe(true);
    rocketStateMcp.disable();
    rocketStateReduxDevTools.enable({ mcp: {} });
    expect(isSessionOn()).toBe(true);
    rocketStateReduxDevTools.disable();
    expect(isSessionOn()).toBe(false);
  });

  it('reports nothing of a store once the bridge is disabled', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const { stateReport } = connectBox('Cart', 0);
    await untilSent();
    rocketStateReduxDevTools.disable();
    stateReport.reportChange();
    await untilSent();

    expect(rocketStateMcp.isEnabled()).toBe(false);
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('does not report a store to the Redux DevTools extension', async () => {
    const sentTypes: string[] = [];
    vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', {
      connect: () => ({
        init: () => {},
        send: (action: { type: string }) => sentTypes.push(action.type),
      }),
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    const requests = captureRequests();
    pod({ items: 0 }, { identify: 'Cart' }).items.set(1);
    connectBox('Session', 1);
    await untilSent();

    expect(sentTypes).toEqual(['pod/Cart']);
    expect(eventTypes(requests)).toEqual(['pod/Cart', 'zustand/Session']);
  });
});
