import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import { reportStore, rocketStateMcp } from '../src/adapters';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';

/** A store written by hand, with the two functions `useSyncExternalStore` takes. */
function createCounterStore() {
  let state = { count: 0 };
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    increment() {
      state = { count: state.count + 1 };
      listeners.forEach((listener) => listener());
    },
    listenerCount: () => listeners.size,
  };
}

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportStore', () => {
  it('reports what the store holds as it is connected, and every change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = createCounterStore();
    stops.push(reportStore(counter.subscribe, counter.getSnapshot, { identify: 'Counter' }));
    counter.increment();
    counter.increment();
    await untilSent();

    expect(eventTypes(requests)).toEqual(['store/Counter', 'store/Counter', 'store/Counter']);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { count: 0 },
      { count: 1 },
      { count: 2 },
    ]);
  });

  it('takes a part of what the store holds, when the snapshot function picks one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = createCounterStore();
    stops.push(
      reportStore(counter.subscribe, () => counter.getSnapshot().count, { identify: 'Count' }),
    );
    counter.increment();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1]);
  });

  it('removes its listener, says the label ended, and reports no more once it is ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = createCounterStore();
    const stop = reportStore(counter.subscribe, counter.getSnapshot, { identify: 'Counter' });
    stop();
    counter.increment();
    await untilSent();

    expect(counter.listenerCount()).toBe(0);
    expect(sentEvents(requests)).toHaveLength(2);
    expect(sentEvents(requests)[1]).toMatchObject({ identify: 'Counter', ended: true });
  });

  it('tells a session that starts later what the store holds by then', async () => {
    const requests = captureRequests();
    const counter = createCounterStore();
    stops.push(reportStore(counter.subscribe, counter.getSnapshot, { identify: 'Counter' }));
    counter.increment();
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Counter: { count: 1 } });
  });

  it('makes no report, and throws nothing into the store, when the snapshot cannot be read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = createCounterStore();
    let isBroken = false;
    stops.push(
      reportStore(
        counter.subscribe,
        () => {
          if (isBroken) {
            throw new Error('the store was closed');
          }
          return counter.getSnapshot();
        },
        { identify: 'Counter' },
      ),
    );
    isBroken = true;

    expect(() => counter.increment()).not.toThrow();
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('leaves the store working as before while no session is on', () => {
    const requests = captureRequests();
    const counter = createCounterStore();
    stops.push(reportStore(counter.subscribe, counter.getSnapshot, { identify: 'Counter' }));
    counter.increment();

    expect(counter.getSnapshot()).toEqual({ count: 1 });
    expect(requests).toHaveLength(0);
  });

  it('takes the functions `useSyncExternalStore` takes, and refuses a store without a label', () => {
    type Subscribe = Parameters<typeof reportStore>[0];
    type Options = Parameters<typeof reportStore>[2];

    expectTypeOf<(onStoreChange: () => void) => () => void>().toMatchTypeOf<Subscribe>();
    expectTypeOf<{ identify: string }>().toMatchTypeOf<Options>();
    expectTypeOf<Record<string, never>>().not.toMatchTypeOf<Options>();
  });

  it('is read by the server as state, with what one change did to it', async () => {
    const server = await startMcpServerUnderTest();
    try {
      rocketStateMcp.enable({ port: server.port });
      const counter = createCounterStore();
      stops.push(reportStore(counter.subscribe, counter.getSnapshot, { identify: 'Counter' }));
      const { cursor } = await server.callTool('wait_for_event', {
        since: '0-0',
        match: 'store/Counter',
      });
      counter.increment();
      const waited = await server.callTool('wait_for_event', { since: cursor });
      const [event] = waited.events as Array<Record<string, unknown>>;

      expect(event).toMatchObject({ type: 'store/Counter', changed: ['Counter.count'] });
      expect((await server.callTool('get_state', { path: 'Counter' })).state).toEqual({
        count: 1,
      });
    } finally {
      rocketStateMcp.disable();
      await server.stop();
    }
  });
});
