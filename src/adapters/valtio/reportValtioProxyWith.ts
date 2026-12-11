import { reportState } from '../reportedState';

export interface ReportValtioProxyOptions {
  /** The name the MCP server shows the state under, as a pod's `identify` is. */
  identify: string;
}

/** Valtio's `snapshot()`, as far as the adapter uses it. */
export type ValtioSnapshot = (proxyObject: object) => unknown;
/** Valtio's `subscribe()`, as far as the adapter uses it. */
export type ValtioSubscribe = (proxyObject: object, callback: () => void) => () => void;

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
  const stateReport = reportState('valtio', options.identify, () => snapshot(proxyObject));
  let unsubscribe: () => void;
  try {
    unsubscribe = subscribe(proxyObject, () => stateReport.reportChange());
  } catch {
    // Not a proxy of the Valtio it was handed (Valtio warns of it in development:
    // "Please use proxy object"). Reporting never fails the app, so nothing is reported
    stateReport.stopReporting();
    return () => {};
  }
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
