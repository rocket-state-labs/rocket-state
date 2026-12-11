import { fileURLToPath } from 'node:url';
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
import { runFrameStage } from '../docs/.vitepress/theme/hub/stage/runFrameStage';
import {
  bundleFrame,
  frameFileName,
  stageFrames,
} from '../docs/.vitepress/theme/hub/stage/stageFrames';
import {
  FRAME_APP_ELEMENT_ID,
  FRAME_STYLES,
  writeFramePage,
} from '../docs/.vitepress/theme/hub/stage/frameStyles';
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
    // (The new session starts a turn after the app stopped, and its greeting leaves a turn later)
    await untilSent();
    await untilSent();

    expect(stopped).toEqual(['stopped']);
    expect(messages[0]).toMatchObject({ kind: 'ready', view: [{ name: 'Count', value: '0' }] });
    expect(messages).toContainEqual(
      expect.objectContaining({ kind: 'request', request: expect.objectContaining({ number: 1 }) }),
    );
  });
});

describe('a live stage, run as a frame runs it (a library that needs a page)', () => {
  /**
   * The frame's window, as far as the stage uses it, with the page that hosts it as its
   * `parent`. In Node the frame's window is the global scope, so that the session's sender
   * (which calls the global `fetch`) reaches the `fetch` the frame's stage puts there.
   */
  function createFrameWindow() {
    const toHost: StageMessage[] = [];
    const host = {
      postMessage: (message: StageMessage, targetOrigin: string) => {
        expect(targetOrigin).toBe('https://rocket-state.test');
        toHost.push(message);
      },
    };
    const listeners: Array<(event: MessageEvent<StageCommand>) => void> = [];
    const heights = [120, 120, 180];
    // (What the app renders: its bottom is the height the frame needs)
    const appElement = {
      id: FRAME_APP_ELEMENT_ID,
      getBoundingClientRect: () => ({ bottom: heights.shift() ?? 180 }),
    };
    let resized: (() => void) | undefined;
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('origin', 'https://rocket-state.test');
    vi.stubGlobal('parent', host);
    vi.stubGlobal(
      'addEventListener',
      (_type: string, listener: (event: MessageEvent<StageCommand>) => void) => {
        listeners.push(listener);
      },
    );
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === FRAME_APP_ELEMENT_ID ? appElement : null),
      body: {},
      // (Never shorter than the frame: what the stage must not measure)
      documentElement: { getBoundingClientRect: () => ({ height: 900 }) },
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(onResize: () => void) {
          resized = onResize;
        }
        observe() {}
      },
    );
    const send = (
      command: StageCommand,
      source: unknown = host,
      origin = 'https://rocket-state.test',
    ) =>
      listeners.forEach((listener) =>
        listener({ data: command, source, origin } as MessageEvent<StageCommand>),
      );
    const setHeights = (next: number[]) => heights.splice(0, heights.length, ...next);
    return { toHost, appElement, send, resize: () => resized?.(), setHeights };
  }

  function runCartFrame() {
    const cart = createSlice({
      name: 'cart',
      initialState: { items: [] as string[] },
      reducers: {
        added(state) {
          state.items.push('fuel-cell');
        },
      },
    });
    const renderedInto: unknown[] = [];
    runFrameStage({
      sessionName: 'Frame',
      createApp(showView, appElement): StageApp {
        renderedInto.push(appElement);
        const reporter = reduxReporter({ identify: 'Cart' });
        const store = configureStore({
          reducer: { cart: cart.reducer },
          middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
        });
        const unsubscribe = store.subscribe(showView);
        const stop = () => {
          unsubscribe();
          reporter.stopReporting();
        };
        stops.push(stop);
        return {
          controls: [],
          readView: () => [{ name: 'Cart', value: store.getState().cart.items.join(', ') }],
          act: () => store.dispatch(cart.actions.added()),
          stop,
        };
      },
    });
    return { renderedInto };
  }

  it('hands the app the element of the frame it renders into', () => {
    const { appElement } = createFrameWindow();
    const { renderedInto } = runCartFrame();

    expect(renderedInto).toEqual([appElement]);
  });

  it("takes the session's requests with the frame's own fetch, and tells the page that hosts it", async () => {
    const realFetch = globalThis.fetch;
    const { toHost } = createFrameWindow();
    runCartFrame();
    await untilSent();

    expect(globalThis.fetch).not.toBe(realFetch);
    expect(toHost[0]).toMatchObject({ kind: 'ready', sessionName: 'Frame', controls: [] });
    expect(toHost).toContainEqual(
      expect.objectContaining({ kind: 'request', request: expect.objectContaining({ number: 1 }) }),
    );
    expect(toHost).toContainEqual(
      expect.objectContaining({
        kind: 'read',
        events: [expect.objectContaining({ type: 'redux/Cart' })],
      }),
    );
  });

  it('obeys the page that hosts it, and no other window or origin', async () => {
    const { toHost, send } = createFrameWindow();
    runCartFrame();
    await untilSent();
    send({ kind: 'act', controlId: 'add' }, { postMessage() {} });
    send({ kind: 'act', controlId: 'add' }, undefined, 'https://elsewhere.test');
    await untilSent();
    expect(toHost.filter((message) => message.kind === 'view')).toEqual([]);

    send({ kind: 'act', controlId: 'add' });
    await untilSent();
    expect(toHost).toContainEqual({ kind: 'view', view: [{ name: 'Cart', value: 'fuel-cell' }] });
  });

  it('tells the page the height of what the app renders, each time it changes, also as it shrinks', () => {
    const { toHost, resize, setHeights } = createFrameWindow();
    runCartFrame();
    resize();
    resize();
    setHeights([90]);
    resize();

    expect(toHost.filter((message) => message.kind === 'size')).toEqual([
      { kind: 'size', height: 120 },
      { kind: 'size', height: 180 },
      { kind: 'size', height: 90 },
    ]);
  });
});

describe("a stage's frame page", () => {
  it('loads the module as the bundler built it: a module, or one classic script', () => {
    expect(writeFramePage('/stage.tsx?worker_file&type=module', true)).toContain(
      '<script type="module" src="/stage.tsx?worker_file&type=module"></script>',
    );
    expect(writeFramePage('/assets/stage-1a2b.js', false)).toContain(
      '<script src="/assets/stage-1a2b.js"></script>',
    );
  });

  it("carries the host's styles before its own, the host's dark or light, and the app's element", () => {
    const page = writeFramePage(
      '/stage.js',
      false,
      '<link rel="stylesheet" href="/style.css">',
      'dark',
    );

    expect(page).toContain('<html lang="en" class="dark">');
    expect(page.indexOf('/style.css')).toBeLessThan(page.indexOf(FRAME_STYLES));
    expect(page).toContain(`<div id="${FRAME_APP_ELEMENT_ID}"></div>`);
  });
});

describe('a stage, given a message that is no command of its own', () => {
  it('leaves it alone', async () => {
    const messages: StageMessage[] = [];
    let listener: ((event: MessageEvent<StageCommand>) => void) | undefined;
    const acted: string[] = [];
    runStage(
      {
        sessionName: 'Quiet',
        createApp: () => ({
          controls: [],
          readView: () => [],
          act: (controlId) => acted.push(controlId),
          stop() {},
        }),
      },
      {
        // (The session's requests go to the stage, never to the network)
        set fetch(fetchOfStage: unknown) {
          vi.stubGlobal('fetch', fetchOfStage);
        },
        get fetch(): unknown {
          return globalThis.fetch;
        },
        postMessage: (message) => messages.push(message),
        addEventListener: (_type, added) => {
          listener = added;
        },
      },
    );
    listener?.({ data: { kind: 'theme' } } as unknown as MessageEvent<StageCommand>);
    await untilSent();

    expect(acted).toEqual([]);
    expect(messages.filter((message) => message.kind === 'threw')).toEqual([]);
  });
});

describe("a stage frame's script, as the site bundles it", () => {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
  const theme = `${root}/docs/.vitepress/theme`;
  const aliases = [
    { find: /^rocket-state\/adapters\/([\w-]+)$/, replacement: `${root}/src/adapters/$1/index.ts` },
    { find: /^rocket-state\/adapters$/, replacement: `${root}/src/adapters/index.ts` },
  ];
  const reactFrame = `${theme}/libraries/react/reactStage.frame.tsx`;
  const recoilFrame = `${theme}/libraries/recoil/recoilStage.frame.tsx`;

  it("runs React's development build and keeps every name, as on a developer's machine", async () => {
    const { code, inputs } = await bundleFrame(reactFrame, undefined, aliases, root);

    expect(code).toContain('react.development');
    expect(code).not.toContain('react.production');
    expect(code).toMatch(/function AddButton\(/);
    expect(inputs).toContain(reactFrame);
  }, 60_000);

  it('runs on the React a frame asks for, as the frame, the library and the adapter import it', async () => {
    const { code, inputs } = await bundleFrame(recoilFrame, '18', aliases, root);

    expect(code).toContain('var ReactVersion = "18.3.1"');
    expect(code).not.toContain('"19.');
    expect(inputs.some((input) => /react-dom@18\./.test(input))).toBe(true);
    expect(inputs.some((input) => input.includes(`${root}/src/adapters/recoil/`))).toBe(true);
  }, 60_000);

  it("bundles a worker's module the same way, with each library's development build", async () => {
    const mobxWorker = `${theme}/libraries/mobx/mobxStage.worker.ts`;
    const { code, inputs } = await bundleFrame(mobxWorker, undefined, aliases, root);

    // (MobX's production build is a file of its own, whose spy does nothing)
    expect(inputs.some((input) => /mobx\.cjs\.production/.test(input))).toBe(false);
    expect(inputs.some((input) => /node_modules\/.*mobx@/.test(input))).toBe(true);
    expect(code).not.toContain('process.env.NODE_ENV');
    expect(code).toMatch(/function createMobxStageApp\(/);
  }, 60_000);

  it("takes a worker's module as `?stage`, as it takes a frame's as `?frame`", async () => {
    const context = {
      resolve: async (source: string) => ({ id: `${theme}/libraries/redux/${source.slice(2)}` }),
      addWatchFile: () => {},
      emitFile: () => 'ref2',
    };
    const build = stageFrames({ aliases, root });
    build.configResolved({ command: 'build', base: '/' });
    const id = (await build.resolveId.call(
      context as never,
      './reduxStage.worker.ts?stage',
      'x',
    )) as string;

    expect(id).toMatch(/reduxStage\.worker\.ts\?stage$/);
    expect(await build.load.call(context as never, id)).toBe(
      'export default import.meta.ROLLUP_FILE_URL_ref2;',
    );
  }, 60_000);

  it('refuses a React the repository does not install', async () => {
    await expect(bundleFrame(recoilFrame, '17', aliases, root)).rejects.toThrow(
      'A frame asks for React 17, which the repository does not install',
    );
  });

  it('names the script after its module, its React and its content', () => {
    expect(frameFileName('/a/recoilStage.frame.tsx', '18', 'one')).toMatch(
      /^assets\/stage-frames\/recoilStage\.frame-react18-[0-9a-f]{10}\.js$/,
    );
    expect(frameFileName('/a/x.frame.tsx', undefined, 'one')).toBe(
      frameFileName('/b/x.frame.tsx', undefined, 'one'),
    );
    expect(frameFileName('/a/x.frame.tsx', undefined, 'one')).not.toBe(
      frameFileName('/a/x.frame.tsx', undefined, 'two'),
    );
  });

  it('serves the same script on the dev server as it writes in the build, and none to the server render', async () => {
    type Hooked = {
      resolve: (source: string) => Promise<{ id: string }>;
      addWatchFile: (file: string) => void;
      emitFile: (file: { fileName: string; source: string }) => string;
    };
    const emitted: Array<{ fileName: string; source: string }> = [];
    const context: Hooked = {
      resolve: async (source) => ({
        id: source.startsWith('./') ? `${theme}/libraries/recoil/${source.slice(2)}` : source,
      }),
      addWatchFile: () => {},
      emitFile: (file) => {
        emitted.push(file);
        return 'ref1';
      },
    };
    const build = stageFrames({ aliases, root: `${root}/` });
    build.configResolved({ command: 'build', base: '/' });
    const id = (await build.resolveId.call(
      context as never,
      './recoilStage.frame.tsx?frame&react=18',
      'x',
    )) as string;
    expect(await build.load.call(context as never, id, { ssr: true })).toBe('export default "";');
    expect(await build.load.call(context as never, id)).toBe(
      'export default import.meta.ROLLUP_FILE_URL_ref1;',
    );

    const serve = stageFrames({ aliases, root });
    serve.configResolved({ command: 'serve', base: '/' });
    const address = JSON.parse(
      ((await serve.load.call(context as never, id)) as string).replace(/^export default |;$/g, ''),
    ) as string;
    type Middleware = (
      request: { url?: string },
      response: { setHeader(): void; end(body: string): void },
      next: () => void,
    ) => void;
    let handler: Middleware | undefined;
    serve.configureServer({
      middlewares: {
        use: (added: Middleware) => {
          handler = added;
        },
      },
    } as never);
    let served = '';
    handler?.(
      { url: `${address}?t=1` },
      { setHeader() {}, end: (body) => (served = body) },
      () => {},
    );

    expect(`/${emitted[0].fileName}`).toBe(address);
    expect(served).toBe(emitted[0].source);
  }, 60_000);
});
