import { describe, it, expect, vi, afterEach } from 'vitest';
import { reportStore, rocketStateMcp } from '../src/adapters';
import { rocketStateReduxDevTools } from '../src/devtools';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * When `reportStore` runs the store's code: a listener can cost an app or change what
 * it does (it mounts a Nanostores store, starts a cold observable), so nothing of the
 * store is called before a session is on.
 */

function createStore() {
  let count = 0;
  const listeners = new Set<() => void>();
  const calls = { subscribe: 0, getSnapshot: 0, describeChange: 0 };
  return {
    calls,
    subscribe(listener: () => void) {
      calls.subscribe += 1;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      calls.getSnapshot += 1;
      return { count };
    },
    add() {
      count += 1;
      listeners.forEach((listener) => listener());
    },
    listenerCount: () => listeners.size,
  };
}

type TestStore = ReturnType<typeof createStore>;

const stops: Array<() => void> = [];

function report(store: TestStore): () => void {
  const stop = reportStore(store.subscribe, store.getSnapshot, {
    identify: 'Counter',
    describeChange: () => {
      store.calls.describeChange += 1;
      return undefined;
    },
  });
  stops.push(stop);
  return stop;
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
});

describe('reportStore while no session is on', () => {
  it('calls nothing of the store: not `subscribe`, not `getSnapshot`', () => {
    captureRequests();
    const store = createStore();
    report(store);
    store.add();

    expect(store.calls).toEqual({ subscribe: 0, getSnapshot: 0, describeChange: 0 });
  });

  it('calls nothing of the store either when it is ended before any session', () => {
    captureRequests();
    const store = createStore();
    report(store)();
    rocketStateMcp.enable();

    expect(store.calls.subscribe).toBe(0);
  });
});

describe('reportStore and the sessions that start and end', () => {
  it('subscribes at the call when a session is on', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store);

    expect(store.listenerCount()).toBe(1);
  });

  it('subscribes as a session starts later, and reports every change from then on', async () => {
    const requests = captureRequests();
    const store = createStore();
    report(store);
    store.add();
    rocketStateMcp.enable();
    store.add();
    await untilSent();

    expect(store.listenerCount()).toBe(1);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ count: 1 }, { count: 2 }]);
  });

  it('subscribes as the bridge starts a session too', () => {
    captureRequests();
    const store = createStore();
    report(store);
    rocketStateReduxDevTools.enable({ mcp: {} });

    expect(store.listenerCount()).toBe(1);
  });

  it('stays subscribed once the session ends, and reads nothing of the store then', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store);
    const readsDuringSession = store.calls.getSnapshot;
    rocketStateMcp.disable();
    store.add();

    expect(store.listenerCount()).toBe(1);
    expect(store.calls.getSnapshot).toBe(readsDuringSession);
    expect(store.calls.describeChange).toBe(0);
  });

  it('keeps its one subscription through the sessions that follow', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store);
    rocketStateMcp.disable();
    store.add();
    rocketStateMcp.enable();
    store.add();
    await untilSent();

    expect(store.calls.subscribe).toBe(1);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ count: 1 }, { count: 2 }]);
  });

  it('takes its label back by changing while no session is on, and reads nothing of the store then', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createStore();
    const second = createStore();
    report(first);
    report(second);
    rocketStateMcp.disable();
    const callsBefore = { ...first.calls };
    first.add();
    expect(first.calls).toEqual(callsBefore);

    rocketStateMcp.enable();
    await untilSent();
    expect(requests[requests.length - 1].batch.state).toEqual({ Counter: { count: 1 } });
  });

  it('removes its listener when it is ended after the session ended', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const stop = report(store);
    rocketStateMcp.disable();
    stop();

    expect(store.listenerCount()).toBe(0);
  });

  it('throws nothing into the app when `subscribe` throws, and tries again as the next session starts', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    let isBroken = true;
    const subscribe = (listener: () => void) => {
      if (isBroken) {
        throw new Error('not ready');
      }
      return store.subscribe(listener);
    };

    expect(() =>
      stops.push(reportStore(subscribe, store.getSnapshot, { identify: 'Counter' })),
    ).not.toThrow();
    isBroken = false;
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    expect(store.listenerCount()).toBe(1);
  });
});
