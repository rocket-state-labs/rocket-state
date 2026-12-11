import { readActiveSession } from '../devtools/mcpSender';
import { readError, reportErrorEvent } from './errorEvents';

export interface ReportErrorsOptions {
  /** Report what was thrown and caught by nothing (`error/uncaught`). Default: `true`. */
  uncaught?: boolean | undefined;
  /** Report promises rejected with no handler (`error/unhandled rejection`). Default: `true`. */
  unhandledRejections?: boolean | undefined;
}

type ErrorKind = 'uncaught' | 'unhandled rejection';

/** The part of a page's (or a worker's, or Deno's) global object that is used. */
interface EventTargetGlobal {
  addEventListener(type: string, listener: (event: never) => void): void;
  removeEventListener(type: string, listener: (event: never) => void): void;
}

/** The part of Node's `process` that is used. */
interface NodeProcess {
  on(name: string, listener: (error: unknown, origin: string) => void): unknown;
  off(name: string, listener: (error: unknown, origin: string) => void): unknown;
}

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

/** React Native's `ErrorUtils`, which every uncaught error of its JavaScript reaches. */
interface ReactNativeErrorUtils {
  getGlobalHandler(): GlobalErrorHandler | undefined;
  setGlobalHandler(handler: GlobalErrorHandler | undefined): void;
}

/** Tells the session that is on, if one is, of an error nothing caught. */
function reportUncaught(kind: ErrorKind, error: unknown, source?: string): void {
  // (Nothing of the error is read while no session is on)
  if (readActiveSession() !== undefined) {
    const { name, message } = readError(error);
    reportErrorEvent(kind, error, { message, name, source });
  }
}

/** Where an `ErrorEvent` says the error was thrown: `app.js:12`. */
function readSource(event: ErrorEvent): string | undefined {
  return event.filename ? `${event.filename}:${event.lineno}` : undefined;
}

/**
 * Listens on a global object that has events (a page, a worker, Deno): `error` and
 * `unhandledrejection`, which every browser fires for what nothing caught. The listeners
 * only read the event: they never call `preventDefault()`, so the browser prints the
 * error as before.
 */
function listenToEvents(target: EventTargetGlobal, options: ReportErrorsOptions): () => void {
  const onError = (event: ErrorEvent): void =>
    // (A script of another origin hands over no error, only "Script error.")
    reportUncaught('uncaught', event.error ?? event.message, readSource(event));
  const onRejection = (event: PromiseRejectionEvent): void =>
    reportUncaught('unhandled rejection', event.reason);
  if (options.uncaught !== false) {
    target.addEventListener('error', onError);
  }
  if (options.unhandledRejections !== false) {
    target.addEventListener('unhandledrejection', onRejection);
  }
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}

/**
 * Listens to Node's `uncaughtExceptionMonitor`, which observes an uncaught error without
 * handling it: the process does afterwards what it did without the listener. Node also
 * names it for a rejection no handler took when that rejection ends the process (the
 * default since Node 15): it is reported as `unhandled rejection`. A listener of
 * `unhandledRejection` would keep the process alive instead, so none is added, and a
 * rejection that does not end the process (`--unhandled-rejections=warn`, or an app's own
 * `unhandledRejection` listener) is not reported.
 */
function listenToProcess(nodeProcess: NodeProcess, options: ReportErrorsOptions): () => void {
  const onUncaught = (error: unknown, origin: string): void => {
    const isRejection = origin === 'unhandledRejection';
    const isWanted = isRejection ? options.unhandledRejections : options.uncaught;
    if (isWanted !== false) {
      reportUncaught(isRejection ? 'unhandled rejection' : 'uncaught', error);
    }
  };
  nodeProcess.on('uncaughtExceptionMonitor', onUncaught);
  return () => {
    nodeProcess.off('uncaughtExceptionMonitor', onUncaught);
  };
}

/**
 * Takes React Native's global handler, which every error nothing caught reaches, and
 * hands each error on to the handler that was there (the red screen in development, the
 * crash of a fatal error in a release). The handler that was there is put back as it
 * stops, unless another was set since: that one is left as it is.
 */
function listenToErrorUtils(errorUtils: ReactNativeErrorUtils): () => void {
  const previousHandler = errorUtils.getGlobalHandler();
  const handler: GlobalErrorHandler = (error, isFatal) => {
    reportUncaught('uncaught', error);
    previousHandler?.(error, isFatal);
  };
  errorUtils.setGlobalHandler(handler);
  return () => {
    if (errorUtils.getGlobalHandler() === handler) {
      errorUtils.setGlobalHandler(previousHandler);
    }
  };
}

/**
 * Reports what the app throws and nothing catches to the MCP session that is on: a
 * coding agent driving an app whose console it cannot read (React Native, a Node process,
 * a page it does not watch) learns that something threw, and what. Call it once, in
 * development:
 *
 * ```ts
 * if (process.env.NODE_ENV !== 'production') {
 *   rocketStateMcp.enable();
 *   reportErrors();
 * }
 * ```
 *
 * The server lists each as an event of its own, `error/uncaught` or
 * `error/unhandled rejection`, with `error` (`"TypeError: x is undefined"`) and the action
 * `{ message, name, source }` (`source`, `app.js:12`, where the browser says), and counts
 * them in `status`. Never the stack, nor the error itself: an HTTP client's error holds
 * the request's headers.
 *
 * - In a browser, a worker or Deno: the global `error` and `unhandledrejection` events.
 * - In React Native: `ErrorUtils`' global handler, which it hands every error on to. A
 *   rejection no handler took is not reported there.
 * - In Node: `uncaughtExceptionMonitor`, which observes and does not handle. An uncaught
 *   error ends the process right after it unless the app handles `uncaughtException`, and
 *   the report, which leaves in the next turn, is then lost. A rejection no handler took
 *   is reported only when Node raises it as an uncaught error (its default).
 *
 * It never handles an error, never calls `preventDefault()`, and reads nothing of an
 * error while no session is on; it keeps nothing for later. It touches no global until it
 * is called, and the function it returns removes everything it added. It reports to the
 * session that is on, whichever switch started it: `rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well.
 */
export function reportErrors(options: ReportErrorsOptions = {}): () => void {
  const globals = globalThis as {
    ErrorUtils?: ReactNativeErrorUtils;
    addEventListener?: unknown;
    process?: Partial<NodeProcess>;
  };
  // (One of the three, so that no error is reported twice where a runtime has more)
  if (globals.ErrorUtils !== undefined) {
    return options.uncaught === false ? () => {} : listenToErrorUtils(globals.ErrorUtils);
  }
  if (typeof globals.addEventListener === 'function') {
    return listenToEvents(globals as EventTargetGlobal, options);
  }
  if (typeof globals.process?.on === 'function') {
    return listenToProcess(globals.process as NodeProcess, options);
  }
  return () => {};
}
