import { describe, it, expect, vi, afterEach } from 'vitest';
import { combineReducers, createStore, type Reducer, type UnknownAction } from 'redux';
import { rocketStateMcp } from '../src/adapters';
import { reportReduxStore } from '../src/adapters/redux';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

function counterReducer(count = 0, action: UnknownAction): number {
  if (action.type === 'counter/increased') {
    return count + 1;
  }
  if (action.type === 'counter/broken') {
    throw new Error('The counter cannot take that');
  }
  return count;
}

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportReduxStore, for a store that takes no middleware', () => {
  it('reports what the store holds as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Counter']);
    expect(requests[0].batch.state).toEqual({ Counter: 0 });
  });

  it('reports every change of the state, without an action, which a store does not tell', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.dispatch({ type: 'counter/increased' });
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [0, undefined],
      [1, undefined],
      [2, undefined],
    ]);
  });

  it('reports nothing for a dispatch that left the state as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.dispatch({ type: 'counter/unknown' });
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('lets an error a reducer throws reach the app, and reports nothing for it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));

    expect(() => store.dispatch({ type: 'counter/broken' })).toThrow(
      'The counter cannot take that',
    );
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('is told to a session that starts after it was connected, with the state then', async () => {
    const requests = captureRequests();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.dispatch({ type: 'counter/increased' });
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Counter: 1 });
  });

  it('leaves the store working as before while no session is on, and sends nothing', () => {
    const requests = captureRequests();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.dispatch({ type: 'counter/increased' });

    expect(store.getState()).toBe(1);
    expect(requests).toHaveLength(0);
  });

  it('stops listening to the store when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    let listenersLeft = 0;
    const stop = reportReduxStore(
      {
        getState: store.getState,
        subscribe(listener) {
          listenersLeft += 1;
          const unsubscribe = store.subscribe(listener);
          return () => {
            listenersLeft -= 1;
            unsubscribe();
          };
        },
      },
      { identify: 'Counter' },
    );
    stop();
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(listenersLeft).toBe(0);
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('reports what `replaceReducer()` changed, as it happens', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reducerOf = (names: string[]) =>
      combineReducers(
        Object.fromEntries(names.map((name) => [name, counterReducer])),
      ) as unknown as Reducer<Record<string, number>, UnknownAction>;
    const store = createStore(reducerOf(['first']));
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.replaceReducer(reducerOf(['first', 'second']));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { first: 0 },
      { first: 0, second: 0 },
    ]);
  });

  it('reports the change a listener subscribed before it makes by dispatching, with the change that woke that listener', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch({ type: 'counter/increased' });
      }
    });
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 2]);
  });

  it('reports each change, in order, when it was connected before the listener that dispatches', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    stops.push(reportReduxStore(store, { identify: 'Counter' }));
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch({ type: 'counter/increased' });
      }
    });
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1, 2]);
  });
});
