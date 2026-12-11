import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { combineReducers, createStore, type Reducer, type UnknownAction } from 'redux';
import { rocketStateMcp } from '../src/adapters';
import { reportReduxStore } from '../src/adapters/redux';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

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
  vi.restoreAllMocks();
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

  it('calls nothing of the app and reports nothing for a change in whose dispatch a listener ended it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(counterReducer);
    const stateSanitizer = vi.fn((count: number) => count);
    let stop = () => {};
    // (Subscribed first: Redux still calls the report's listener in that dispatch)
    store.subscribe(() => stop());
    stop = reportReduxStore(store, { identify: 'Counter', stateSanitizer });
    stateSanitizer.mockClear();
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(stateSanitizer).not.toHaveBeenCalled();
    expect(labelsAndEndings(requests)).toEqual(['Counter', 'Counter ended']);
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
    expect(labelsAndEndings(requests)).toEqual(['Counter', 'Counter ended']);
  });

  it('lets the one of two stores under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstStore = createStore(counterReducer);
    const secondStore = createStore(counterReducer);
    const stopFirst = reportReduxStore(firstStore, { identify: 'Counter' });
    stops.push(reportReduxStore(secondStore, { identify: 'Counter' }));
    firstStore.dispatch({ type: 'counter/increased' });
    secondStore.dispatch({ type: 'counter/increased' });
    secondStore.dispatch({ type: 'counter/increased' });
    stopFirst();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual([
      'Counter',
      'Counter',
      'Counter',
      'Counter',
      'Counter',
    ]);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 0, 1, 1, 2]);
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

describe('reportReduxStore, with `stateSanitizer` and `selectors`', () => {
  const shopReducer = combineReducers({ apples: counterReducer, pears: counterReducer });
  const pearsReducer = (pears = 0, action: UnknownAction) =>
    action.type === 'pears/added' ? pears + 1 : pears;

  it('reports what `stateSanitizer` returns, and no change that left that as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(combineReducers({ apples: counterReducer, pears: pearsReducer }));
    stops.push(
      reportReduxStore(store, {
        identify: 'Shop',
        stateSanitizer: (state) => ({ apples: state.apples }),
      }),
    );
    store.dispatch({ type: 'pears/added' });
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { apples: 0 },
      { apples: 1 },
    ]);
  });

  it('reports the results of `selectors` under the label `Shop selectors` when one changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(shopReducer);
    stops.push(
      reportReduxStore(store, {
        identify: 'Shop',
        selectors: { fruit: (state) => state.apples + state.pears },
      }),
    );
    store.dispatch({ type: 'counter/increased' });
    await untilSent();

    expect(eventTypes(requests)).toEqual([
      'redux/Shop',
      'redux/Shop selectors',
      'redux/Shop',
      'redux/Shop selectors',
    ]);
    expect(sentEvents(requests)[3].value).toEqual({ fruit: 2 });
  });

  it('stops calling `selectors` when the function it returned is called', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore(shopReducer);
    const fruit = vi.fn((state: { apples: number; pears: number }) => state.apples);
    const stop = reportReduxStore(store, { identify: 'Shop', selectors: { fruit } });
    stop();
    store.dispatch({ type: 'counter/increased' });

    expect(fruit).toHaveBeenCalledOnce();
  });
});

/** A slice reducer whose `shelf/pushed` pushes into its list and returns the same slice. */
function shelfReducer(shelf = { books: [] as string[] }, action: UnknownAction) {
  if (action.type === 'shelf/pushed') {
    shelf.books.push(action.book as string);
    return shelf;
  }
  if (action.type === 'shelf/added') {
    return { books: [...shelf.books, action.book as string] };
  }
  return shelf;
}

function createShelfStore() {
  return createStore(
    combineReducers({ shelf: shelfReducer }) as unknown as Reducer<
      { shelf: { books: string[] } },
      UnknownAction
    >,
  );
}

describe('reportReduxStore, and a state changed in place', () => {
  it('sends a dispatch after which the state is the same object, with sameObject and the content then', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShelfStore();
    stops.push(reportReduxStore(store, { identify: 'Shelf' }));
    store.dispatch({ type: 'shelf/pushed', book: 'Emma' });
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: { shelf: { books: ['Emma'] } },
      sameObject: true,
    });
  });

  it('sends a correct update without sameObject', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createShelfStore();
    stops.push(reportReduxStore(store, { identify: 'Shelf' }));
    store.dispatch({ type: 'shelf/added', book: 'Emma' });
    await untilSent();

    expect(sentEvents(requests)[1]).not.toHaveProperty('sameObject');
  });

  it('reads nothing of the store for such a dispatch while no session is on', () => {
    const requests = captureRequests();
    const store = createShelfStore();
    const stateSanitizer = vi.fn((state: unknown) => state);
    stops.push(reportReduxStore(store, { identify: 'Shelf', stateSanitizer }));
    store.dispatch({ type: 'shelf/pushed', book: 'Emma' });

    expect(stateSanitizer).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
  });
});

describe('reportReduxStore, as an agent reads a state changed in place', () => {
  let server: McpServerUnderTest;

  beforeEach(async () => {
    server = await startMcpServerUnderTest();
  });

  afterEach(async () => {
    await server.stop();
  });

  it('reads changedInPlace on a store reported with reportReduxStore, which names no action', async () => {
    rocketStateMcp.enable({ port: server.port });
    const store = createShelfStore();
    stops.push(reportReduxStore(store, { identify: 'Shelf' }));
    const { cursor } = await server.callTool('wait_for_event', { since: '0-0' });
    store.dispatch({ type: 'shelf/looked' });
    store.dispatch({ type: 'shelf/pushed', book: 'Emma' });
    const waited = await server.callTool('wait_for_event', { since: cursor });

    expect(waited.events).toEqual([
      expect.objectContaining({ changed: ['Shelf.shelf.books[0]'], changedInPlace: true }),
    ]);
    expect((await server.callTool('status')).unchangedReportsNotStored).toBe(1);
  });
});
