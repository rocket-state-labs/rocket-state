/**
 * The worker side of a live stage: one library's app, with its real adapter, reporting to a
 * real session (`rocketStateMcp`), whose requests never leave the worker.
 *
 * Why a worker: the session's sender posts each request with the global `fetch`, and a
 * program has one session. In the page's own global scope, catching those requests would
 * mean replacing the page's `fetch`, and the session would be shared with everything else on
 * the page. A worker has a global scope of its own: its `fetch` is replaced here and nowhere
 * else, and its session is the stage's alone. The server's side is `StageReader`.
 *
 * A library's stage is a module of its own (`theme/libraries/<id>/<id>Stage.worker.ts`) that
 * calls `runStage()` with a function that builds its app; `defineLiveStage()` starts it.
 */
import type { WireBatch } from '../../../../../src/mcp/wire';
import { rocketStateMcp } from '../../../../../src/adapters';
import type { StageCommand, StageControl, StageMessage, StageViewRow } from './stageProtocol';
import { StageReader } from './stageReader';

/** One library's app on the stage, as its module builds it. */
export interface StageApp {
  controls: StageControl[];
  /** What the app shows now, a few lines. */
  readView(): StageViewRow[];
  /** Runs a control's action. What it throws reaches the page as the app would see it. */
  act(controlId: string): unknown;
  /** Ends the app's reports (and timers): the stage starts again, or goes. */
  stop(): void;
}

export interface StageDefinition {
  /** The name `status` would show for the app (`rocketStateMcp.enable({ name })`). */
  sessionName: string;
  /**
   * Builds the app; `showView` is called whenever what it shows may have changed. On a stage
   * run in a frame (`runFrameStage()`), `appElement` is the element of the frame's page the app
   * may render into (React's root, say), and the reader sees what it renders; in a worker there
   * is none.
   */
  createApp(showView: () => void, appElement?: HTMLElement): StageApp;
}

/** The number the stage's server counts its events from, as a real one draws its own. */
function drawStartingNumber(): number {
  return 1 + Math.floor(Math.random() * 2 ** 30);
}

/**
 * The global scope the stage runs in, as far as it uses it: a worker's, or a frame's
 * (`runFrameStage()`). Its `fetch` is replaced, so it must be a scope of the stage's own.
 */
export interface StageScope {
  fetch: unknown;
  postMessage(message: StageMessage): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<StageCommand>) => void): void;
}

export function runStage(definition: StageDefinition, scope: StageScope = self as unknown as StageScope,
  appElement?: HTMLElement,): void {
  let reader = new StageReader(drawStartingNumber());
  let requestCount = 0;
  let app: StageApp | undefined;
  /** Between a restart and the new session: what the old one still sends is not shown. */
  let isRestarting = false;

  const post = (message: StageMessage): void => scope.postMessage(message);
  const showView = (): void => {
    if (app !== undefined) {
      post({ kind: 'view', view: app.readView() });
    }
  };

  // The session's requests end here: what the app sent goes to the page, and to the reader,
  // which answers as the server does (`204`, or `409` when it wants the whole state again)
  scope.fetch = async (_url: string, init: { body: string }) => {
    if (isRestarting) {
      return { ok: true, status: 204 };
    }
    const batch = JSON.parse(init.body) as WireBatch;
    const firstId = reader.receive(batch);
    requestCount += 1;
    post({
      kind: 'request',
      request: {
        number: requestCount,
        characters: init.body.length,
        carriesState: batch.state !== undefined,
        events: [...batch.events],
        firstId,
      },
    });
    post({ kind: 'read', events: reader.readEvents() });
    return { ok: true, status: 204 };
  };

  function start(): void {
    isRestarting = false;
    reader = new StageReader(drawStartingNumber());
    requestCount = 0;
    rocketStateMcp.enable({ name: definition.sessionName });
    app = definition.createApp(showView, appElement);
    post({
      kind: 'ready',
      controls: app.controls,
      view: app.readView(),
      sessionName: definition.sessionName,
    });
  }

  scope.addEventListener('message', (event) => {
    const command = event.data;
    if (command.kind === 'restart') {
      isRestarting = true;
      app?.stop();
      // (A report a library ends a turn after it is stopped, as React's hooks end theirs, ends
      // in the session it belonged to: the new session starts after that turn)
      setTimeout(() => {
        rocketStateMcp.disable();
        start();
      }, 0);
      return;
    }
    // (A message of another kind is not the stage's: a frame's page may be told other things)
    if (command.kind !== 'act') {
      return;
    }
    try {
      // (An action that returns a promise, a thunk's, may fail later: that is the app's too)
      void Promise.resolve(app?.act(command.controlId)).catch((error: unknown) => {
        post({ kind: 'threw', controlId: command.controlId, message: String(error) });
      });
    } catch (error) {
      post({ kind: 'threw', controlId: command.controlId, message: String(error) });
    }
  });

  start();
}
