import { describe, it, expect, vi, afterEach } from 'vitest';
import { createStore, type UnknownAction } from 'redux';
import { configureStore, createSlice } from '@reduxjs/toolkit';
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

  it('reports a Redux Toolkit store, its slices as one state', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartSlice = createSlice({
      name: 'cart',
      initialState: { items: [] as string[] },
      reducers: {
        added: (cart, action: { payload: string }) => void cart.items.push(action.payload),
      },
    });
    const store = configureStore({ reducer: { cart: cartSlice.reducer, count: counterReducer } });
    stops.push(reportReduxStore(store, { identify: 'Shop' }));
    store.dispatch(cartSlice.actions.added('tea'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { cart: { items: [] }, count: 0 },
      { cart: { items: ['tea'] }, count: 0 },
    ]);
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
});
