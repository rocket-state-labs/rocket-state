import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applyMiddleware,
  combineReducers,
  createStore,
  type Middleware,
  type Reducer,
  type UnknownAction,
} from 'redux';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

interface CartState {
  items: string[];
}

function cartReducer(state: CartState = { items: [] }, action: UnknownAction): CartState {
  if (action.type === 'cart/added') {
    return { items: [...state.items, action.item as string] };
  }
  if (action.type === 'cart/broken') {
    throw new Error('The cart cannot take that');
  }
  return state;
}

/** The thunk middleware, as `redux-thunk` writes it: a function is called, not reduced. */
const thunk: Middleware = (api) => (next) => (action) => {
  if (typeof action === 'function') {
    return action(api.dispatch, api.getState);
  }
  return next(action);
};

/**
 * A store with these middleware, made the way every Redux takes it: `applyMiddleware`
 * wrapping `createStore`. (Redux 3.1 added the enhancer as `createStore`'s second
 * argument, which Redux then applies in this same way)
 */
function createStoreWith<State>(
  reducer: Reducer<State, UnknownAction>,
  ...middlewares: Middleware[]
) {
  return applyMiddleware(...middlewares)(createStore)(reducer);
}

/** Every reporter a test made, ended in `afterEach`. */
const reporters: ReduxReporter[] = [];

function shopReporter(): ReduxReporter {
  const reporter = reduxReporter({ identify: 'Shop' });
  reporters.push(reporter);
  return reporter;
}

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reduxReporter, the middleware, in a plain Redux store', () => {
  it('reports the state the reducers begin with as the store is created', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createStoreWith(cartReducer, shopReporter());
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Shop']);
    expect(requests[0].batch.state).toEqual({ Shop: { items: [] } });
  });

  it('reports every action with the state it left', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    const [, added] = sentEvents(requests);
    expect(added.action).toEqual({ type: 'cart/added', item: 'tea' });
    expect(added.value).toEqual({ items: ['tea'] });
  });

  it('reports an action that changed nothing, with the state as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    store.dispatch({ type: 'cart/unknown' });
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.action, event.value])).toEqual([
      [undefined, { items: [] }],
      [{ type: 'cart/unknown' }, { items: [] }],
    ]);
  });

  it('reports the whole state of `combineReducers` under its one label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counterReducer = (count = 0, action: UnknownAction) =>
      action.type === 'counter/increased' ? count + 1 : count;
    const rootReducer = combineReducers({ cart: cartReducer, counter: counterReducer });
    const store = createStoreWith(rootReducer, shopReporter());
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(eventTypes(requests)).toEqual(['redux/Shop', 'redux/Shop']);
    expect(sentEvents(requests)[1].value).toEqual({ cart: { items: [] }, counter: 1 });
  });

  it('writes what JSON cannot hold, in the state and in the action, as the tags of the wire', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reducer = (
      state: { seen: Map<string, Date> } = { seen: new Map() },
      action: UnknownAction,
    ) => (action.type === 'seen' ? { seen: new Map([['tea', new Date(0)]]) } : state);
    const store = createStoreWith(reducer, shopReporter());
    store.dispatch({ type: 'seen', at: new Date(0), onDone: function done() {} });
    await untilSent();

    const seen = sentEvents(requests)[1];
    expect(seen.value).toEqual({
      seen: {
        __type: 'Map',
        value: [['tea', { __type: 'Date', value: '1970-01-01T00:00:00.000Z' }]],
      },
    });
    expect(seen.action).toEqual({
      type: 'seen',
      at: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
      onDone: { __type: 'Function', value: 'done' },
    });
  });

  it('returns what the rest of the chain returns, untouched', () => {
    captureRequests();
    rocketStateMcp.enable();
    const answer = { answered: true };
    const answering: Middleware = () => () => () => answer;
    const store = createStoreWith(cartReducer, shopReporter(), answering);

    expect(store.dispatch({ type: 'cart/added', item: 'tea' })).toBe(answer);
  });

  it('passes a thunk on to the thunk middleware after it, and reports the actions the thunk dispatches', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter(), thunk);
    const returned = store.dispatch(((dispatch: (action: UnknownAction) => void) => {
      dispatch({ type: 'cart/added', item: 'tea' });
      return Promise.resolve('thunk done');
    }) as unknown as UnknownAction);
    await untilSent();

    await expect(returned).resolves.toBe('thunk done');
    expect(sentEvents(requests).map((event) => event.action)).toEqual([
      undefined,
      { type: 'cart/added', item: 'tea' },
    ]);
  });

  it('sees, placed after the thunk middleware, only the actions that reach the reducers', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, thunk, shopReporter());
    store.dispatch(((dispatch: (action: UnknownAction) => void) => {
      dispatch({ type: 'cart/added', item: 'tea' });
      dispatch({ type: 'cart/added', item: 'milk' });
    }) as unknown as UnknownAction);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [] },
      { items: ['tea'] },
      { items: ['tea', 'milk'] },
    ]);
  });

  it('lets an error a reducer throws reach the app as it would without it, and reports nothing for it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());

    expect(() => store.dispatch({ type: 'cart/broken' })).toThrow('The cart cannot take that');
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
    expect(store.getState()).toEqual({ items: [] });
  });

  it("lets Redux's own refusal of something that is not an action through, and reports nothing for it", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    const notAnAction = (() => undefined) as unknown as UnknownAction;

    expect(() => store.dispatch(notAnAction)).toThrow(/plain objects/);
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('is told to a session that starts after the store was created, with the state then', async () => {
    const requests = captureRequests();
    const store = createStoreWith(cartReducer, shopReporter());
    store.dispatch({ type: 'cart/added', item: 'tea' });
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Shop: { items: ['tea'] } });
  });

  it('leaves the store working as before while no session is on, and sends nothing', () => {
    const requests = captureRequests();
    const store = createStoreWith(cartReducer, shopReporter());
    store.dispatch({ type: 'cart/added', item: 'tea' });

    expect(store.getState()).toEqual({ items: ['tea'] });
    expect(requests).toHaveLength(0);
  });

  it('reports no more once it is stopped, and still passes every action on', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = shopReporter();
    const store = createStoreWith(cartReducer, reporter);
    reporter.stopReporting();
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
    expect(store.getState()).toEqual({ items: ['tea'] });
  });

  it('never changes the state or the action it reports', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    const action = Object.freeze({ type: 'cart/added', item: 'tea' });
    store.dispatch(action);
    await untilSent();

    expect(action).toEqual({ type: 'cart/added', item: 'tea' });
    expect(store.getState()).toEqual({ items: ['tea'] });
  });
});
