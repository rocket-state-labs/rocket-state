import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyMiddleware,
  combineReducers,
  configureStore,
  createSlice,
  legacy_createStore as createStore,
  type PayloadAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reduxReporter, reportReduxStore } from '../src/adapters/redux';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import { runStage, type StageApp } from '../docs/.vitepress/theme/hub/stage/runStage';
import type { StageCommand, StageMessage } from '../docs/.vitepress/theme/hub/stage/stageProtocol';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import { untilSent } from './helpers/mcpRequests';

/**
 * A library's live stage shows what an agent reads of its session, worked out in the browser
 * by `StageReader`, since the server's own `EventStore` cannot load there. These tests send
 * the same requests to both and expect the same events, so that a stage can only show what
 * the server would.
 */

const STARTING_NUMBER = 4242;

/** What ends each report a test made: a live report is told to every session that starts after. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** Hands every request the session makes to the real server's store and to the stage's reader. */
function receiveInBoth() {
  const server = new EventStore(STARTING_NUMBER);
  const reader = new StageReader(STARTING_NUMBER);
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as WireBatch;
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  return { server, reader };
}

async function listedByServer(server: EventStore): Promise<unknown> {
  const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
  return listed.events;
}

interface Cart {
  items: string[];
}

/** A plain reducer that pushes into its list and returns it: the state changes in place. */
function cartPushedInPlace(state: Cart = { items: [] }, action: UnknownAction): Cart {
  if (action.type === 'cart/pushed') {
    state.items.push(action.payload as string);
  }
  return state;
}

const shelf = createSlice({
  name: 'shelf',
  initialState: { books: [] as Array<{ id: number; title: string }> },
  reducers: {
    added(state, action: PayloadAction<{ id: number; title: string }>) {
      state.books.unshift(action.payload);
    },
    looked() {},
    broken(state) {
      (state as unknown as { missing: { title: string } }).missing.title = 'never';
    },
  },
});

describe("a live stage's reader", () => {
  it("holds the events the server holds, each as the server's list shows it", async () => {
    const { server, reader } = receiveInBoth();
    rocketStateMcp.enable({ name: 'Stage' });

    const reporter = reduxReporter({
      identify: 'Shop',
      selectors: {
        bookCount: (state: { shelf: { books: unknown[] } }) => state.shelf.books.length,
      },
    });
    const toolkitStore = configureStore({
      reducer: { shelf: shelf.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });
    const cartReporter = reduxReporter({ identify: 'Cart' });
    stops.push(cartReporter.stopReporting);
    const plainStore = createStore(
      combineReducers({ cart: cartPushedInPlace }),
      applyMiddleware(cartReporter),
    );
    const listenedStore = configureStore({ reducer: { shelf: shelf.reducer } });
    const stopListening = reportReduxStore(listenedStore, { identify: 'Listened' });
    await untilSent();

    toolkitStore.dispatch(shelf.actions.added({ id: 1, title: 'Emma' }));
    toolkitStore.dispatch(shelf.actions.added({ id: 2, title: 'Persuasion' }));
    toolkitStore.dispatch(shelf.actions.looked());
    expect(() => toolkitStore.dispatch(shelf.actions.broken())).toThrow(TypeError);
    plainStore.dispatch({ type: 'cart/pushed', payload: 'fuel-cell' });
    // (A dispatch that changed nothing: sent with `sameObject`, and held by neither)
    listenedStore.dispatch(shelf.actions.looked());
    listenedStore.dispatch(shelf.actions.added({ id: 3, title: 'Emma' }));
    stopListening();
    reporter.stopReporting();
    await untilSent();

    const expected = await listedByServer(server);
    expect(reader.readEvents()).toEqual(expected);
    // (So that the comparison is of something: every kind of event is there)
    expect(JSON.stringify(expected)).toContain('"changedInPlace":true');
    expect(JSON.stringify(expected)).toContain('"error":"TypeError');
    expect(JSON.stringify(expected)).toContain('"ended":true');
    expect(JSON.stringify(expected)).toContain('"inserted":true');
  });

  it('numbers a new session on from the last, as the server does', async () => {
    const { server, reader } = receiveInBoth();
    rocketStateMcp.enable({ name: 'Stage' });
    const reporter = reduxReporter({ identify: 'Shop' });
    stops.push(reporter.stopReporting);
    const store = configureStore({
      reducer: { shelf: shelf.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });
    store.dispatch(shelf.actions.added({ id: 1, title: 'Emma' }));
    await untilSent();
    rocketStateMcp.disable();
    rocketStateMcp.enable({ name: 'Stage again' });
    store.dispatch(shelf.actions.added({ id: 2, title: 'Persuasion' }));
    await untilSent();

    expect(reader.readEvents()).toEqual(await listedByServer(server));
  });
});

describe('a live stage, run as its worker runs it', () => {
  /** The worker's global scope: its `fetch` is the one the session's sender calls. */
  function createScope() {
    const messages: StageMessage[] = [];
    let listener: ((event: MessageEvent<StageCommand>) => void) | undefined;
    const scope = {
      set fetch(fetchOfStage: unknown) {
        vi.stubGlobal('fetch', fetchOfStage);
      },
      get fetch(): unknown {
        return globalThis.fetch;
      },
      postMessage: (message: StageMessage) => messages.push(message),
      addEventListener: (_type: 'message', added: (event: MessageEvent<StageCommand>) => void) => {
        listener = added;
      },
    };
    const send = (command: StageCommand) =>
      listener?.({ data: command } as MessageEvent<StageCommand>);
    return { scope, messages, send };
  }

  function runCounterStage(scope: ReturnType<typeof createScope>['scope']) {
    const counter = createSlice({
      name: 'counter',
      initialState: { count: 0 },
      reducers: {
        added(state) {
          state.count += 1;
        },
      },
    });
    const stopped: string[] = [];
    let stopApp: (() => void) | undefined;
    stops.push(() => stopApp?.());
    runStage(
      {
        sessionName: 'Counter',
        createApp(showView): StageApp {
          const reporter = reduxReporter({ identify: 'Counter' });
          const store = configureStore({
            reducer: { counter: counter.reducer },
            middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
          });
          const unsubscribe = store.subscribe(showView);
          stopApp = () => {
            unsubscribe();
            reporter.stopReporting();
          };
          return {
            controls: [
              { id: 'add', label: 'Add one', note: 'counter/added' },
              { id: 'throw', label: 'Throw', note: 'throws', tone: 'throws' },
            ],
            readView: () => [{ name: 'Count', value: String(store.getState().counter.count) }],
            act(controlId) {
              if (controlId === 'throw') {
                throw new TypeError('The counter cannot take that');
              }
              return store.dispatch(counter.actions.added());
            },
            stop() {
              stopped.push('stopped');
              unsubscribe();
              reporter.stopReporting();
            },
          };
        },
      },
      scope,
    );
    return { stopped };
  }

  it('starts the app and its session, and tells the page its controls and what it shows', async () => {
    const { scope, messages } = createScope();
    runCounterStage(scope);
    await untilSent();

    expect(messages[0]).toEqual({
      kind: 'ready',
      controls: [
        { id: 'add', label: 'Add one', note: 'counter/added' },
        { id: 'throw', label: 'Throw', note: 'throws', tone: 'throws' },
      ],
      view: [{ name: 'Count', value: '0' }],
      sessionName: 'Counter',
    });
    expect(messages).toContainEqual(
      expect.objectContaining({
        kind: 'request',
        request: expect.objectContaining({ number: 1, carriesState: true }),
      }),
    );
  });

  it('runs a control, and hands the page the request it made and the events an agent reads', async () => {
    const { scope, messages, send } = createScope();
    runCounterStage(scope);
    await untilSent();
    messages.length = 0;
    send({ kind: 'act', controlId: 'add' });
    await untilSent();

    expect(messages).toContainEqual({ kind: 'view', view: [{ name: 'Count', value: '1' }] });
    const request = messages.find((message) => message.kind === 'request');
    expect(request).toMatchObject({
      request: {
        number: 2,
        carriesState: false,
        events: [{ source: 'redux', identify: 'Counter' }],
      },
    });
    const read = messages.filter((message) => message.kind === 'read').pop();
    expect(read).toMatchObject({
      events: [
        { type: 'redux/Counter' },
        {
          type: 'redux/Counter',
          action: { type: 'counter/added' },
          changes: [{ path: 'Counter.counter.count', before: 0, after: 1 }],
        },
      ],
    });
  });

  it("tells the page what a control's action threw, as the app saw it", async () => {
    const { scope, messages, send } = createScope();
    runCounterStage(scope);
    send({ kind: 'act', controlId: 'throw' });
    await untilSent();

    expect(messages).toContainEqual({
      kind: 'threw',
      controlId: 'throw',
      message: 'TypeError: The counter cannot take that',
    });
  });

  it('stops the app and starts it again, in a new session, when the page asks', async () => {
    const { scope, messages, send } = createScope();
    const { stopped } = runCounterStage(scope);
    send({ kind: 'act', controlId: 'add' });
    await untilSent();
    messages.length = 0;
    send({ kind: 'restart' });
    await untilSent();

    expect(stopped).toEqual(['stopped']);
    expect(messages[0]).toMatchObject({ kind: 'ready', view: [{ name: 'Count', value: '0' }] });
    expect(messages).toContainEqual(
      expect.objectContaining({ kind: 'request', request: expect.objectContaining({ number: 1 }) }),
    );
  });
});
