import { reportState } from '../reportedState';
import { copyState } from './stateCopy';

export interface ReportValtioProxyOptions<State extends object = object> {
  /** The name the MCP server shows the state under, as a pod's `identify` is. */
  identify: string;
  /**
   * What of the state is reported, made from its snapshot (frozen, of the state's
   * shape): `select: (snapshot) => snapshot.value`. Without it, the whole snapshot.
   */
  select?: (snapshot: State) => unknown;
}

/** A promise in the state, as Valtio 1.7.3 to 1.13 mark it as it settles. */
interface ValtioPromise {
  status?: string;
  value?: unknown;
  reason?: unknown;
}

/**
 * Valtio's `snapshot()`, as far as the adapter uses it. Valtio 1.7.3 to 1.13 take a
 * second argument, which reads a promise the state holds; Valtio 2 takes none.
 */
export type ValtioSnapshot = (
  proxyObject: object,
  readPromise: (promise: ValtioPromise) => unknown,
) => unknown;
/** Valtio's `subscribe()`, as far as the adapter uses it: never with a third argument. */
export type ValtioSubscribe = (proxyObject: object, callback: () => void) => () => void;

/**
 * A promise in the state, as Valtio 1.7.3 to 1.13 ask the adapter to read it: the value
 * it was fulfilled with, `{ promiseRejectedWith: reason }` once it was rejected, and
 * nothing (the property is left out) while it is pending. Valtio's own reading throws
 * then, and from 1.10.1 on, where the property is enumerable, that left the whole state
 * unreadable.
 */
function readSettledPromise(promise: ValtioPromise): unknown {
  return promise.status === 'rejected' ? { promiseRejectedWith: promise.reason } : promise.value;
}

/**
 * `reportValtioProxy()` with Valtio's two functions handed in, in place of imported.
 *
 * Valtio is published twice, as ES modules and as CommonJS, and a proxy made by one
 * copy is nothing to the other. In a bundle there is one copy. In Node an `import` of
 * this package is handed its CommonJS build (`scripts/write-node-entries.mjs`), which
 * would require Valtio's CommonJS build while the app imported the ES modules: the
 * adapter would be asked about proxies its Valtio never made, and report nothing. So
 * the file Node imports hands this function the app's own copy (it is built as
 * `dist/adapters/valtio/withValtio.cjs`, which `exports` does not name: an app cannot
 * reach it).
 */
export function reportValtioProxyWith<State extends object>(
  snapshot: ValtioSnapshot,
  subscribe: ValtioSubscribe,
  proxyObject: State,
  options: ReportValtioProxyOptions<State>,
): () => void {
  const { identify, select } = options;
  let isChangePending = false;
  /** What each promise of the state settled to, once it has (Valtio 2), by promise. */
  const promiseOutcomes = new WeakMap<object, { outcome: unknown } | undefined>();

  function readSelection(): unknown {
    const stateSnapshot = snapshot(proxyObject, readSettledPromise) as State;
    return select === undefined ? stateSnapshot : select(stateSnapshot);
  }

  /**
   * A promise of the state, as Valtio 2 keeps it: written as a promise while it is
   * pending, and as what it settled to once it has. Valtio announces nothing as it
   * settles, so a handler is attached to each one reported, once, and the state is
   * reported again when it settles. (The handler handles a rejection too: the app is
   * not told of it as unhandled while a session watches it)
   */
  function copyPromise(value: object): unknown {
    if (typeof (value as PromiseLike<unknown>).then !== 'function') {
      return value;
    }
    const promise = value as PromiseLike<unknown>;
    if (!promiseOutcomes.has(promise)) {
      // (Watched, and not settled yet)
      promiseOutcomes.set(promise, undefined);
      const settle = (outcome: unknown) => {
        promiseOutcomes.set(promise, { outcome });
        stateReport.reportChange();
      };
      promise.then(settle, (reason: unknown) => settle({ promiseRejectedWith: reason }));
    }
    const settled = promiseOutcomes.get(promise);
    return settled === undefined ? promise : settled.outcome;
  }

  function reportChangeNow(): void {
    isChangePending = false;
    stateReport.reportChange();
  }

  let unsubscribe: () => void;
  try {
    // Asked before the state is reported: Valtio 1.2.5 to 1.7.2 give `undefined` as the
    // snapshot of an object that is not a proxy, and the report would show it.
    unsubscribe = subscribe(proxyObject, () => {
      // One report per turn, whatever Valtio does: Valtio 1 and 2 call a subscriber once,
      // in the turn after the writes, and Valtio 3 at each write, in the middle of a
      // `splice` too. So the report waits for the turn to end, and is made once
      if (!isChangePending) {
        isChangePending = true;
        void Promise.resolve().then(reportChangeNow);
      }
    });
  } catch {
    // Not a proxy of the Valtio it was handed: Valtio throws ("Please use proxy object",
    // which 1.2.5 and later warn first in development). Reporting never fails the app,
    // so nothing is reported
    return () => {};
  }
  // (Read only for a session that is on: as it is connected, as a session starts, and
  // after each change)
  const stateReport = reportState('valtio', identify, () =>
    copyState(readSelection(), copyPromise),
  );
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
