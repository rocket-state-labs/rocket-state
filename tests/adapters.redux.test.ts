import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  applyMiddleware,
  combineReducers,
  createStore,
  type Middleware,
  type Reducer,
  type UnknownAction,
} from 'redux';
import { rocketStateMcp } from '../src/adapters';
import {
  reduxReporter,
  type ReduxAction,
  type ReduxReporter,
  type ReduxReporterOptions,
} from '../src/adapters/redux';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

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
  vi.restoreAllMocks();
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

  it('reports an action a reducer throws for as failed, with the error, and no state', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());

    expect(() => store.dispatch({ type: 'cart/broken' })).toThrow('The cart cannot take that');
    await untilSent();
    const [, failed] = sentEvents(requests);
    expect(failed).toEqual({
      at: expect.any(Number),
      source: 'redux',
      identify: 'Shop',
      action: { type: 'cart/broken' },
      error: 'Error: The cart cannot take that',
    });
  });

  it('lets the very error a reducer throws reach the app, and leaves the state as it was', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    let caught: unknown;
    const thrown = new Error('The cart cannot take that');
    store.replaceReducer((state = { items: [] }, action) => {
      if (action.type === 'cart/broken') {
        throw thrown;
      }
      return state;
    });
    try {
      store.dispatch({ type: 'cart/broken' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBe(thrown);
    expect(store.getState()).toEqual({ items: [] });
  });

  it("reports Redux's own refusal of something that is not an action as failed, and lets it through", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(cartReducer, shopReporter());
    const notAnAction = function loadCart() {} as unknown as UnknownAction;

    expect(() => store.dispatch(notAnAction)).toThrow(/plain objects/);
    await untilSent();
    const [, failed] = sentEvents(requests);
    expect(failed.action).toEqual({ __type: 'Function', value: 'loadCart' });
    // (Redux 1 and 2 name it "Invariant Violation")
    expect(failed.error).toMatch(/: Actions must be plain objects/);
  });

  it('reports no failure while no session is on, and lets the error through', () => {
    const requests = captureRequests();
    const store = createStoreWith(cartReducer, shopReporter());

    expect(() => store.dispatch({ type: 'cart/broken' })).toThrow('The cart cannot take that');
    expect(requests).toHaveLength(0);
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

  it('tells the server the label ended once it is stopped, reports no more, and still passes every action on', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = shopReporter();
    const store = createStoreWith(cartReducer, reporter);
    reporter.stopReporting();
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop ended']);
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

function counterReducer(count = 0, action: UnknownAction): number {
  if (action.type === 'counter/added') {
    return count + 1;
  }
  if (action.type === 'counter/doubled') {
    return count * 2;
  }
  if (action.type === 'counter/broken') {
    throw new Error('The counter cannot take that');
  }
  return count;
}

/**
 * Every event's action type (`undefined` for none) with the state it reported, or, for
 * an action that failed, `{ error }` with what threw.
 */
function typesAndStates(requests: Parameters<typeof sentEvents>[0]): unknown[][] {
  return sentEvents(requests).map((event) => [
    (event.action as { type?: unknown } | undefined)?.type,
    event.error === undefined ? event.value : { error: event.error },
  ]);
}

describe('reduxReporter, when an action is dispatched while another is being dispatched', () => {
  it('reports an action a store listener dispatches after the action that woke the listener, each with the state it left', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch({ type: 'counter/doubled' });
      }
    });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/doubled', 2],
    ]);
  });

  it('reports an action that changed nothing before the action a listener dispatched as it ran', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 0) {
        store.dispatch({ type: 'counter/added' });
      }
    });
    store.dispatch({ type: 'counter/unknown' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/unknown', 0],
      ['counter/added', 1],
    ]);
  });

  it('reports what listeners dispatch, one inside another, in the order the reducers ran', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 1 || store.getState() === 2) {
        store.dispatch({ type: 'counter/doubled' });
      }
    });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/doubled', 2],
      ['counter/doubled', 4],
      ['counter/added', 5],
    ]);
  });

  it('reports what a middleware placed after it dispatches once the action is through, after that action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const doublingAfter: Middleware = (api) => (next) => (action) => {
      const result = next(action);
      if ((action as UnknownAction).type === 'counter/added') {
        api.dispatch({ type: 'counter/doubled' });
      }
      return result;
    };
    const store = createStoreWith(counterReducer, shopReporter(), doublingAfter);
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/doubled', 2],
    ]);
  });

  it('reports what a middleware placed after it dispatches before passing the action on, before that action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const addingFirst: Middleware = (api) => (next) => (action) => {
      if ((action as UnknownAction).type === 'counter/doubled') {
        api.dispatch({ type: 'counter/added' });
        api.dispatch({ type: 'counter/added' });
      }
      return next(action);
    };
    const store = createStoreWith(counterReducer, shopReporter(), addingFirst);
    store.dispatch({ type: 'counter/doubled' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/added', 2],
      ['counter/doubled', 4],
    ]);
  });

  it('reports the actions of a thunk a listener dispatches after the action that woke the listener', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, thunk, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch(((dispatch: (action: UnknownAction) => void) => {
          dispatch({ type: 'counter/doubled' });
          dispatch({ type: 'counter/doubled' });
        }) as unknown as UnknownAction);
      }
    });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/doubled', 2],
      ['counter/doubled', 4],
    ]);
  });

  it('reports an action a listener dispatches whose reducer throws as failed, in order, and the actions after it as before', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    const errors: unknown[] = [];
    store.subscribe(() => {
      if (store.getState() === 1) {
        try {
          store.dispatch({ type: 'counter/broken' });
        } catch (error) {
          errors.push(error);
        }
      }
    });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'counter/doubled' });
    await untilSent();

    expect(errors).toHaveLength(1);
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/broken', { error: 'Error: The counter cannot take that' }],
      ['counter/doubled', 2],
    ]);
  });

  it('reports an error a nested dispatch throws once, for the action that threw, when it goes on out of the action that woke the listener', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch({ type: 'counter/broken' });
      }
    });

    expect(() => store.dispatch({ type: 'counter/added' })).toThrow('The counter cannot take that');
    store.dispatch({ type: 'counter/doubled' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/broken', { error: 'Error: The counter cannot take that' }],
      ['counter/doubled', 2],
      ['counter/added', 3],
    ]);
  });

  it('places the actions after a failed nested dispatch where their reducers ran', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.subscribe(() => {
      if (store.getState() === 1) {
        try {
          store.dispatch({ type: 'counter/broken' });
        } catch {
          store.dispatch({ type: 'counter/doubled' });
        }
      }
    });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/broken', { error: 'Error: The counter cannot take that' }],
      ['counter/doubled', 2],
    ]);
  });

  it('reports what a middleware placed after it dispatched for an action whose reducer then throws, then that action as failed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const addingFirst: Middleware = (api) => (next) => (action) => {
      if ((action as UnknownAction).type === 'counter/broken') {
        api.dispatch({ type: 'counter/added' });
      }
      return next(action);
    };
    const store = createStoreWith(counterReducer, shopReporter(), addingFirst);

    expect(() => store.dispatch({ type: 'counter/broken' })).toThrow(
      'The counter cannot take that',
    );
    store.dispatch({ type: 'counter/doubled' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/broken', { error: 'Error: The counter cannot take that' }],
      ['counter/doubled', 2],
    ]);
  });

  it('reports an action whose listener throws, with the state it left, then as failed, and lets the error reach the app', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    const unsubscribe = store.subscribe(() => {
      throw new Error('The listener failed');
    });

    expect(() => store.dispatch({ type: 'counter/added' })).toThrow('The listener failed');
    unsubscribe();
    store.dispatch({ type: 'counter/added' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
      ['counter/added', { error: 'Error: The listener failed' }],
      ['counter/added', 2],
    ]);
  });

  it("lets Redux's own refusal of a reducer that dispatches reach the app, and reports it once, for the action the reducer dispatched", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let dispatchFromReducer: (action: UnknownAction) => unknown = () => undefined;
    const dispatchingReducer = (count = 0, action: UnknownAction) => {
      if (action.type === 'counter/dispatching') {
        dispatchFromReducer({ type: 'counter/added' });
      }
      return counterReducer(count, action);
    };
    const store = createStoreWith(dispatchingReducer, shopReporter());
    dispatchFromReducer = store.dispatch;

    expect(() => store.dispatch({ type: 'counter/dispatching' })).toThrow(
      /Reducers may not dispatch actions/,
    );
    store.dispatch({ type: 'counter/added' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', { error: expect.stringMatching(/Reducers may not dispatch actions/) }],
      ['counter/added', 1],
    ]);
  });
});

describe('reduxReporter, and what does not pass through a middleware', () => {
  function reducerOf(names: string[]): Reducer<Record<string, number>, UnknownAction> {
    return combineReducers(
      Object.fromEntries(names.map((name) => [name, counterReducer])),
    ) as unknown as Reducer<Record<string, number>, UnknownAction>;
  }

  it('reports what `replaceReducer()` changed, without an action, as the next action arrives and before it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(reducerOf(['first']), shopReporter());
    store.replaceReducer(reducerOf(['first', 'second']));
    await untilSent();
    expect(sentEvents(requests)).toHaveLength(1);

    store.dispatch({ type: 'counter/added' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, { first: 0 }],
      [undefined, { first: 0, second: 0 }],
      ['counter/added', { first: 1, second: 1 }],
    ]);
  });

  it('reports nothing more for a `replaceReducer()` that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.replaceReducer((count = 0, action: UnknownAction) => counterReducer(count, action));
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', 1],
    ]);
  });
});

describe('reduxReporter, given to more than one store, stopped, and given unusual actions', () => {
  it('reports every store it is given under the label, the one that changed last shown, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = reduxReporter({ identify: 'Counters' });
    reporters.push(reporter);
    const firstStore = createStoreWith(counterReducer, reporter);
    const secondStore = createStoreWith(cartReducer, reporter);
    firstStore.subscribe(() => {
      secondStore.dispatch({ type: 'cart/added', item: `tea ${String(firstStore.getState())}` });
    });
    firstStore.dispatch({ type: 'counter/added' });
    firstStore.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      [undefined, { items: [] }],
      ['cart/added', { items: ['tea 1'] }],
      ['counter/added', 1],
      ['cart/added', { items: ['tea 1', 'tea 2'] }],
      ['counter/added', 2],
    ]);
    expect(requests[0].batch.state).toEqual({ Counters: 2 });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toMatch(/as "Counters" \(redux, then redux\)/);
  });

  it('tells the server once that the label ended when it is stopped after several stores', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reporter = shopReporter();
    const firstStore = createStoreWith(counterReducer, reporter);
    const secondStore = createStoreWith(counterReducer, reporter);
    reporter.stopReporting();
    reporter.stopReporting();
    firstStore.dispatch({ type: 'counter/added' });
    secondStore.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop', 'Shop ended']);
  });

  it('keeps the store working, reports nothing and throws nothing once stopped, also when listeners dispatch', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = shopReporter();
    const store = createStoreWith(counterReducer, reporter);
    store.subscribe(() => {
      if (store.getState() === 1) {
        store.dispatch({ type: 'counter/doubled' });
      }
    });
    reporter.stopReporting();
    store.dispatch({ type: 'counter/added' });
    expect(() => store.dispatch({ type: 'counter/broken' })).toThrow(
      'The counter cannot take that',
    );
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(store.getState()).toBe(3);
    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop ended']);
  });

  it('leaves a store another reporter took the label from quiet until it changes, and its stop then tells the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstReporter = shopReporter();
    const firstStore = createStoreWith(counterReducer, firstReporter);
    const secondStore = createStoreWith(counterReducer, shopReporter());
    firstStore.dispatch({ type: 'counter/added' });
    secondStore.dispatch({ type: 'counter/doubled' });
    firstReporter.stopReporting();
    await untilSent();

    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      [undefined, 0],
      ['counter/added', 1],
      ['counter/doubled', 0],
    ]);
    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop', 'Shop', 'Shop']);
  });

  it("lets Redux's refusal of an action that is an instance of a class through, and reports it as failed", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    class AddAction {
      type = 'counter/added';
    }
    const store = createStoreWith(counterReducer, shopReporter());

    expect(() => store.dispatch(new AddAction() as unknown as UnknownAction)).toThrow(
      /plain objects/,
    );
    store.dispatch({ type: 'counter/added' });
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/added', { error: expect.stringMatching(/plain objects/) }],
      ['counter/added', 1],
    ]);
  });

  it('reports an action that is an instance of a class, which a middleware after it makes plain, with its fields', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    class AddAction {
      type = 'counter/added';
      by = 'button';
    }
    const makingPlain: Middleware = () => (next) => (action) => next({ ...(action as object) });
    const store = createStoreWith(counterReducer, shopReporter(), makingPlain);
    store.dispatch(new AddAction() as unknown as UnknownAction);
    await untilSent();

    const [, added] = sentEvents(requests);
    expect(added.action).toEqual({ type: 'counter/added', by: 'button' });
    expect(added.value).toBe(1);
  });

  it('reports an action whose type is a symbol, with the symbol written as the tag of the wire', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const added = Symbol('counter/added');
    // (Redux 5 takes string types only: this one gives the reducers the symbol's name)
    const namingSymbols: Middleware = () => (next) => (action) =>
      next({ type: ((action as { type: symbol }).type as symbol).description });
    const store = createStoreWith(counterReducer, shopReporter(), namingSymbols);
    store.dispatch({ type: added } as unknown as UnknownAction);
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({
      type: { __type: 'Symbol', value: 'counter/added' },
    });
    expect(sentEvents(requests)[1].value).toBe(1);
  });
});

interface ShopState {
  cart: CartState;
  counter: number;
}

describe('reduxReporter, with the options that quiet it and report derived values', () => {
  const shopReducer = combineReducers({
    cart: cartReducer,
    counter: counterReducer,
  }) as unknown as Reducer<ShopState, UnknownAction>;

  function createShop(options: Omit<ReduxReporterOptions<ShopState>, 'identify'>) {
    const reporter = reduxReporter<ShopState>({ identify: 'Shop', ...options });
    reporters.push(reporter);
    return createStoreWith(shopReducer, reporter as Middleware);
  }

  /** Every event's label, action type (`undefined` for none) and value. */
  function labelsTypesAndValues(requests: Parameters<typeof sentEvents>[0]): unknown[][] {
    return sentEvents(requests).map((event) => [
      event.identify,
      (event.action as { type?: unknown } | undefined)?.type,
      event.value,
    ]);
  }

  const leavingCounterOut = (_state: ShopState, action: { type: unknown }) =>
    action.type !== 'counter/added';

  it('leaves out an action `predicate` refuses, and reports what it changed without an action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ predicate: leavingCounterOut });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { cart: { items: [] }, counter: 0 }],
      ['Shop', undefined, { cart: { items: [] }, counter: 1 }],
      ['Shop', 'cart/added', { cart: { items: ['tea'] }, counter: 1 }],
    ]);
  });

  it('calls `predicate` with the state the action left, and the action', () => {
    captureRequests();
    rocketStateMcp.enable();
    const predicate = vi.fn(() => true);
    const store = createShop({ predicate });
    store.dispatch({ type: 'cart/added', item: 'tea' });

    expect(predicate.mock.calls).toEqual([
      [
        { cart: { items: ['tea'] }, counter: 0 },
        { type: 'cart/added', item: 'tea' },
      ],
    ]);
  });

  it('reports nothing for an action left out that changed nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ predicate: () => false });
    store.dispatch({ type: 'cart/unknown' });
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('keeps an action in when `predicate` throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      predicate() {
        throw new Error('This predicate is broken');
      },
    });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsTypesAndValues(requests)[1]).toEqual([
      'Shop',
      'counter/added',
      { cart: { items: [] }, counter: 1 },
    ]);
  });

  it('leaves out the actions whose type `actionsDenylist` matches anywhere in it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ actionsDenylist: ['^nothing', 'ter/add'] });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsTypesAndValues(requests).map(([, type]) => type)).toEqual([
      undefined,
      undefined,
      'cart/added',
    ]);
  });

  it('reports only the actions `actionsAllowlist` matches, and then reads no denylist', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ actionsAllowlist: 'cart/', actionsDenylist: 'cart/' });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsTypesAndValues(requests).map(([, type]) => type)).toEqual([
      undefined,
      undefined,
      'cart/added',
    ]);
  });

  it('matches neither list against a type that is not a string', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    // (Redux 5 takes string types only: this one gives the reducers the symbol's name)
    const namingSymbols: Middleware = () => (next) => (action) =>
      next({ type: ((action as { type: symbol }).type as symbol).description });
    const reporter = reduxReporter({ identify: 'Shop', actionsAllowlist: 'cart/' });
    reporters.push(reporter);
    const store = createStoreWith(counterReducer, reporter, namingSymbols);
    store.dispatch({ type: Symbol('counter/added') } as unknown as UnknownAction);
    await untilSent();

    expect(sentEvents(requests)[1].action).toEqual({
      type: { __type: 'Symbol', value: 'counter/added' },
    });
  });

  it('keeps an action in when a list is no pattern', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ actionsDenylist: '(' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsTypesAndValues(requests)[1][1]).toBe('counter/added');
  });

  it('reports the action `actionSanitizer` returns, and the action as it is when it throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      actionSanitizer(action) {
        if (action.type === 'counter/added') {
          throw new Error('This sanitizer is broken');
        }
        return { type: action.type, item: '(left out)' };
      },
    });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.action)).toEqual([
      undefined,
      { type: 'cart/added', item: '(left out)' },
      { type: 'counter/added' },
    ]);
  });

  it('reports what `stateSanitizer` returns, as the store is created and with every action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ stateSanitizer: (state) => state.cart });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { items: [] }],
      ['Shop', 'cart/added', { items: ['tea'] }],
      ['Shop', 'counter/added', { items: ['tea'] }],
    ]);
  });

  it('reports nothing for an action left out that changed nothing of what `stateSanitizer` returns', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      predicate: leavingCounterOut,
      stateSanitizer: (state) => ({ items: state.cart.items }),
    });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { items: [] }],
      ['Shop', 'cart/added', { items: ['tea'] }],
    ]);
  });

  it('reports an action left out that changed what `stateSanitizer` returns, without an action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      predicate: () => false,
      stateSanitizer: (state) => (state.counter > 1 ? { counter: state.counter } : state.counter),
    });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'counter/doubled' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, 0],
      ['Shop', undefined, 1],
      ['Shop', undefined, { counter: 2 }],
      ['Shop', undefined, { counter: 4 }],
    ]);
  });

  it('makes no report `stateSanitizer` throws for, keeps the store working, and makes the next', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      stateSanitizer(state) {
        if (state.counter === 1) {
          throw new Error('This sanitizer is broken');
        }
        return state.counter;
      },
    });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(store.getState().counter).toBe(2);
    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, 0],
      ['Shop', 'counter/added', 2],
    ]);
  });

  it('reports no change `replaceReducer()` made that left what `stateSanitizer` returns as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({ stateSanitizer: (state) => ({ cart: state.cart }) });
    const withMore = combineReducers({
      cart: cartReducer,
      counter: counterReducer,
      more: counterReducer,
    }) as unknown as Reducer<ShopState, UnknownAction>;
    store.replaceReducer(withMore);
    store.dispatch({ type: 'cart/added', item: 'tea' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { cart: { items: [] } }],
      ['Shop', 'cart/added', { cart: { items: ['tea'] } }],
    ]);
  });

  it('reports the results of `selectors` under the label `Shop selectors`, with the action, when one changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      selectors: {
        itemCount: (state) => state.cart.items.length,
        isEmpty: (state) => state.cart.items.length === 0,
      },
    });
    store.dispatch({ type: 'cart/added', item: 'tea' });
    store.dispatch({ type: 'counter/added' });
    store.dispatch({ type: 'cart/unknown' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { cart: { items: [] }, counter: 0 }],
      ['Shop selectors', undefined, { itemCount: 0, isEmpty: true }],
      ['Shop', 'cart/added', { cart: { items: ['tea'] }, counter: 0 }],
      ['Shop selectors', 'cart/added', { itemCount: 1, isEmpty: false }],
      ['Shop', 'counter/added', { cart: { items: ['tea'] }, counter: 1 }],
      ['Shop', 'cart/unknown', { cart: { items: ['tea'] }, counter: 1 }],
    ]);
  });

  it('calls `selectors` only when the state is a new object', () => {
    captureRequests();
    rocketStateMcp.enable();
    const doubled = vi.fn((count: number) => count * 2);
    const reporter = reduxReporter({ identify: 'Counter', selectors: { doubled } });
    reporters.push(reporter);
    const store = createStoreWith(counterReducer, reporter);
    store.dispatch({ type: 'counter/unknown' });
    store.dispatch({ type: 'counter/added' });

    expect(doubled.mock.calls).toEqual([[0], [1]]);
  });

  it('reports a selector that throws as the error it threw, beside the results of the others', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    createShop({
      selectors: {
        broken() {
          throw new Error('This selector is broken');
        },
        counter: (state) => state.counter,
      },
    });
    await untilSent();

    expect(sentEvents(requests)[1].value).toEqual({
      broken: { __type: 'Error', value: 'Error: This selector is broken' },
      counter: 0,
    });
  });

  it('reports the results of `selectors` after an action left out without an action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShop({
      predicate: leavingCounterOut,
      stateSanitizer: (state) => state.cart,
      selectors: { counter: (state) => state.counter },
    });
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, { items: [] }],
      ['Shop selectors', undefined, { counter: 0 }],
      ['Shop selectors', undefined, { counter: 1 }],
    ]);
  });

  it('calls nothing of the app while no session is on, and tells a session that starts what they return', async () => {
    const requests = captureRequests();
    const predicate = vi.fn(() => true);
    const stateSanitizer = vi.fn((state: ShopState) => state.counter);
    const counter = vi.fn((state: ShopState) => state.counter);
    const store = createShop({ predicate, stateSanitizer, selectors: { counter } });
    store.dispatch({ type: 'counter/added' });
    expect([predicate, stateSanitizer, counter].map((spy) => spy.mock.calls.length)).toEqual([
      0, 0, 0,
    ]);

    rocketStateMcp.enable();
    await untilSent();
    expect(labelsTypesAndValues(requests)).toEqual([
      ['Shop', undefined, 1],
      ['Shop selectors', undefined, { counter: 1 }],
    ]);
  });

  it('calls nothing of the app and reports nothing once stopped', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const predicate = vi.fn(() => true);
    const counter = vi.fn((state: ShopState) => state.counter);
    const reporter = reduxReporter<ShopState>({
      identify: 'Shop',
      predicate,
      selectors: { counter },
    });
    const store = createStoreWith(shopReducer, reporter as Middleware);
    reporter.stopReporting();
    store.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(predicate).not.toHaveBeenCalled();
    expect(counter).toHaveBeenCalledOnce();
    expect(labelsAndEndings(requests)).toEqual([
      'Shop',
      'Shop selectors',
      'Shop ended',
      'Shop selectors ended',
    ]);
  });
});

/**
 * One reporter given to several stores, as a store made twice is (a `useState`
 * initializer under React's StrictMode, a module run again by hot reload): every store
 * stays wired, and the labels show the one that was given or changed last.
 */
interface NotedShopState {
  counter: number;
  note: string;
}

function notedShopReducer(
  state: NotedShopState = { counter: 0, note: '' },
  action: UnknownAction,
): NotedShopState {
  if (action.type === 'counter/added') {
    return { ...state, counter: state.counter + 1 };
  }
  if (action.type === 'note/written') {
    return { ...state, note: action.note as string };
  }
  return state;
}

/** A reporter of the label `Shop`, with the selector `isEmpty` when asked. */
function notedShopReporter(withSelectors = false): ReduxReporter {
  const reporter = reduxReporter<NotedShopState>({
    identify: 'Shop',
    selectors: withSelectors ? { isEmpty: (state) => state.counter === 0 } : undefined,
  });
  reporters.push(reporter);
  return reporter;
}

function createNotedShop(reporter: ReduxReporter) {
  return createStoreWith(notedShopReducer, reporter as Middleware);
}

/** Every event as `[label, its value]`. */
function labelsAndValuesSent(requests: Parameters<typeof sentEvents>[0]): unknown[][] {
  return sentEvents(requests).map((event) => [event.identify, event.value]);
}

describe('reduxReporter given to more than one store, which stay wired', () => {
  it('lets a store that changes take back the selectors label with the store label, its results unchanged or not', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = notedShopReporter(true);
    const firstStore = createNotedShop(reporter);
    createNotedShop(reporter);
    firstStore.dispatch({ type: 'note/written', note: 'tea' });
    firstStore.dispatch({ type: 'note/written', note: 'jam' });
    await untilSent();

    expect(labelsAndValuesSent(requests)).toEqual([
      ['Shop', { counter: 0, note: '' }],
      ['Shop selectors', { isEmpty: true }],
      ['Shop', { counter: 0, note: '' }],
      ['Shop selectors', { isEmpty: true }],
      ['Shop', { counter: 0, note: 'tea' }],
      ['Shop selectors', { isEmpty: true }],
      ['Shop', { counter: 0, note: 'jam' }],
    ]);
  });

  it('ends both labels once when it is stopped, whichever store holds them', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = notedShopReporter(true);
    const firstStore = createNotedShop(reporter);
    const secondStore = createNotedShop(reporter);
    firstStore.dispatch({ type: 'counter/added' });
    reporter.stopReporting();
    reporter.stopReporting();
    secondStore.dispatch({ type: 'counter/added' });
    firstStore.dispatch({ type: 'counter/added' });
    await untilSent();

    expect(labelsAndEndings(requests).slice(4)).toEqual([
      'Shop',
      'Shop selectors',
      'Shop ended',
      'Shop selectors ended',
    ]);
  });

  it('lets a store that changes while no session is on take the labels back, for a session that starts later', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    const reporter = notedShopReporter(true);
    const firstStore = createNotedShop(reporter);
    createNotedShop(reporter);
    firstStore.dispatch({ type: 'counter/added' });
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({
      Shop: { counter: 1, note: '' },
      'Shop selectors': { isEmpty: false },
    });
  });

  it('reports a store it is given after it was stopped afresh', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = notedShopReporter();
    const firstStore = createNotedShop(reporter);
    reporter.stopReporting();
    const secondStore = createNotedShop(reporter);
    firstStore.dispatch({ type: 'counter/added' });
    secondStore.dispatch({ type: 'note/written', note: 'tea' });
    reporter.stopReporting();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual([
      'Shop',
      'Shop ended',
      'Shop',
      'Shop',
      'Shop ended',
    ]);
    expect(sentEvents(requests)[3].value).toEqual({ counter: 0, note: 'tea' });
  });
});

interface ShelfState {
  shelf: { books: string[] };
}

/**
 * A slice reducer with Redux's most common bug, `shelf/pushed`, which pushes into the
 * list it holds and returns the same slice, beside the correct `shelf/added`.
 */
function shelfReducer(shelf = { books: [] as string[] }, action: UnknownAction) {
  if (action.type === 'shelf/pushed') {
    shelf.books.push(action.book as string);
    return shelf;
  }
  if (action.type === 'shelf/added') {
    return { books: [...shelf.books, action.book as string] };
  }
  if (action.type === 'shelf/broken') {
    throw new TypeError("Cannot read properties of undefined (reading 'title')");
  }
  return shelf;
}

function createShelfStore(...middlewares: Middleware[]) {
  const reducer = combineReducers({ shelf: shelfReducer }) as unknown as Reducer<
    ShelfState,
    UnknownAction
  >;
  return createStoreWith(reducer, ...middlewares);
}

describe('reduxReporter, and a state changed in place', () => {
  it('reports an action after which the state holds the same slices with sameObject, and the content then', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShelfStore(shopReporter());
    store.dispatch({ type: 'shelf/pushed', book: 'Emma' });
    await untilSent();

    const [, pushed] = sentEvents(requests);
    expect(pushed).toMatchObject({
      action: { type: 'shelf/pushed' },
      value: { shelf: { books: ['Emma'] } },
      sameObject: true,
    });
  });

  it('reports a correct update without sameObject', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShelfStore(shopReporter());
    store.dispatch({ type: 'shelf/added', book: 'Emma' });
    await untilSent();

    expect(sentEvents(requests)[1]).not.toHaveProperty('sameObject');
  });

  it('reports an action that changed nothing with sameObject, and the state as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShelfStore(shopReporter());
    store.dispatch({ type: 'shelf/looked' });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: { shelf: { books: [] } },
      sameObject: true,
    });
  });

  it('never reports sameObject for a state that is a number', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter());
    store.dispatch({ type: 'counter/unknown' });
    await untilSent();

    expect(sentEvents(requests)[1]).not.toHaveProperty('sameObject');
  });
});

describe('reduxReporter, and an action that fails', () => {
  it('reports a failed action the options leave out, through actionSanitizer', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = reduxReporter({
      identify: 'Shop',
      actionsDenylist: 'counter/',
      actionSanitizer: (action) => ({ type: action.type, sanitized: true }),
    });
    reporters.push(reporter);
    const store = createStoreWith(counterReducer, reporter);

    expect(() => store.dispatch({ type: 'counter/broken' })).toThrow();
    await untilSent();
    expect(sentEvents(requests)[1]).toMatchObject({
      action: { type: 'counter/broken', sanitized: true },
      error: 'Error: The counter cannot take that',
    });
  });

  it('reports a failed action as it is when actionSanitizer throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = reduxReporter({
      identify: 'Shop',
      actionSanitizer: () => {
        throw new Error('This sanitizer is broken');
      },
    });
    reporters.push(reporter);
    const store = createStoreWith(counterReducer, reporter);

    expect(() => store.dispatch({ type: 'counter/broken', secret: 1 })).toThrow(
      'The counter cannot take that',
    );
    await untilSent();
    expect(sentEvents(requests)[1].action).toEqual({ type: 'counter/broken', secret: 1 });
  });

  it('hands something that is not an action to no actionSanitizer', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const actionSanitizer = vi.fn((action: ReduxAction) => action);
    const reporter = reduxReporter({ identify: 'Shop', actionSanitizer });
    reporters.push(reporter);
    const store = createStoreWith(counterReducer, reporter);

    expect(() => store.dispatch(Promise.resolve() as unknown as UnknownAction)).toThrow();
    await untilSent();
    expect(actionSanitizer).not.toHaveBeenCalled();
    expect(sentEvents(requests)[1].action).toEqual({ __type: 'Promise' });
  });

  it('reports no failure once the reporter is stopped, and lets the error through', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const reporter = shopReporter();
    const store = createStoreWith(counterReducer, reporter);
    reporter.stopReporting();

    expect(() => store.dispatch({ type: 'counter/broken' })).toThrow(
      'The counter cannot take that',
    );
    await untilSent();
    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop ended']);
  });

  it('reports a thunk a middleware after it runs, which throws, as failed once', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter(), thunk);
    const failingThunk = (dispatch: (action: UnknownAction) => unknown) => {
      dispatch({ type: 'counter/broken' });
    };

    expect(() => store.dispatch(failingThunk as unknown as UnknownAction)).toThrow(
      'The counter cannot take that',
    );
    await untilSent();
    expect(typesAndStates(requests)).toEqual([
      [undefined, 0],
      ['counter/broken', { error: 'Error: The counter cannot take that' }],
    ]);
  });

  it('passes a thunk a middleware after it runs on, and returns what it returns', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStoreWith(counterReducer, shopReporter(), thunk);
    const returning = () => 'done';

    expect(store.dispatch(returning as unknown as UnknownAction)).toBe('done');
  });
});

describe('reduxReporter, as an agent reads a failed action and a state changed in place', () => {
  let server: McpServerUnderTest;

  beforeEach(async () => {
    server = await startMcpServerUnderTest();
  });

  afterEach(async () => {
    await server.stop();
  });

  const shelfError = "TypeError: Cannot read properties of undefined (reading 'title')";

  /** The shelf store reporting to the server, and a cursor from after it connected. */
  async function createReportedShelf() {
    rocketStateMcp.enable({ port: server.port });
    const store = createShelfStore(shopReporter());
    const { cursor } = await server.callTool('wait_for_event', { since: '0-0' });
    return { store, cursor };
  }

  it('lists an action whose reducer threw with its error, and changes no state', async () => {
    const { store, cursor } = await createReportedShelf();
    expect(() => store.dispatch({ type: 'shelf/broken' })).toThrow(TypeError);
    const waited = await server.callTool('wait_for_event', { since: cursor });

    expect(waited.events).toEqual([
      {
        id: expect.any(Number),
        msSinceSessionStart: expect.any(Number),
        type: 'redux/Shop',
        action: { type: 'shelf/broken' },
        error: shelfError,
      },
    ]);
    expect((await server.callTool('get_state')).state).toEqual({ Shop: { shelf: { books: [] } } });
  });

  it('counts the failed action in status, as the latest error', async () => {
    const { store } = await createReportedShelf();
    expect(() => store.dispatch({ type: 'shelf/broken' })).toThrow(TypeError);
    await server.callTool('wait_for_event', { since: '0-0', error: true });

    expect(await server.callTool('status')).toMatchObject({
      errorEvents: 1,
      latestError: { type: 'redux/Shop', error: shelfError },
    });
  });

  it('reads changedInPlace on the action whose slice reducer mutated its list', async () => {
    const { store, cursor } = await createReportedShelf();
    store.dispatch({ type: 'shelf/pushed', book: 'Emma' });
    const waited = await server.callTool('wait_for_event', { since: cursor });
    const [pushed] = waited.events as Array<{ id: number }>;

    expect(pushed).toMatchObject({
      action: { type: 'shelf/pushed', book: 'Emma' },
      changed: ['Shop.shelf.books[0]'],
      changedInPlace: true,
    });
    expect(await server.callTool('get_event', { id: pushed.id })).toMatchObject({
      changedInPlace: true,
      hint: expect.stringContaining('it was mutated in place'),
    });
  });

  it('marks neither a correct update nor an action that changed nothing', async () => {
    const { store, cursor } = await createReportedShelf();
    store.dispatch({ type: 'shelf/added', book: 'Emma' });
    store.dispatch({ type: 'shelf/looked' });
    const listed = await server.callTool('wait_for_event', { since: cursor, settleMs: 50 });

    expect(listed.events).toEqual([
      expect.not.objectContaining({ changedInPlace: true }),
      expect.not.objectContaining({ changedInPlace: true }),
    ]);
  });
});
