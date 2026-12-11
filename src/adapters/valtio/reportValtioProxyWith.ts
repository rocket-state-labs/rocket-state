import { reportState } from '../reportedState';

export interface ReportValtioProxyOptions {
  /** The name the MCP server shows the state under, as a pod's `identify` is. */
  identify: string;
}

/** A promise in the state, which Valtio 1.7.3 to 1.13 give `value` once it is fulfilled. */
interface ValtioPromise {
  value?: unknown;
}

/**
 * Valtio's `snapshot()`, as far as the adapter uses it. Valtio 1.7.3 to 1.13 take a
 * second argument, which reads a promise the state holds; Valtio 2 takes none.
 */
export type ValtioSnapshot = (
  proxyObject: object,
  readPromise: (promise: ValtioPromise) => unknown,
) => unknown;
/** Valtio's `subscribe()`, as far as the adapter uses it. */
export type ValtioSubscribe = (proxyObject: object, callback: () => void) => () => void;

/**
 * A promise in the state, as Valtio 1.7.3 to 1.13 ask the adapter to read it: the value
 * it was fulfilled with, and nothing (the property is left out) while it is pending or
 * once it was rejected. Valtio's own reading throws then, and from 1.10.1 on, where the
 * property is enumerable, that left the whole state unreadable.
 */
function readFulfilledValue(promise: ValtioPromise): unknown {
  return promise.value;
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
export function reportValtioProxyWith(
  snapshot: ValtioSnapshot,
  subscribe: ValtioSubscribe,
  proxyObject: object,
  options: ReportValtioProxyOptions,
): () => void {
  let unsubscribe: () => void;
  try {
    // Asked before the state is reported: Valtio 1.2.5 to 1.7.2 give `undefined` as the
    // snapshot of an object that is not a proxy, and the report would show it. (Valtio
    // calls a subscriber in a later turn, when `stateReport` is there)
    unsubscribe = subscribe(proxyObject, () => stateReport.reportChange());
  } catch {
    // Not a proxy of the Valtio it was handed: Valtio throws ("Please use proxy object",
    // which 1.2.5 and later warn first in development). Reporting never fails the app,
    // so nothing is reported
    return () => {};
  }
  const stateReport = reportState('valtio', options.identify, () =>
    snapshot(proxyObject, readFulfilledValue),
  );
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
