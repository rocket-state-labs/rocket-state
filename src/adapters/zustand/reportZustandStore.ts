import { reportState } from '../reportedState';

/**
 * The part of a Zustand store this adapter uses. A store made with `create()` (the
 * hook) and one made with `createStore()` (`zustand/vanilla`) both have it, in every
 * version of Zustand from 3 on.
 */
export interface ZustandStore {
  getState(): unknown;
  subscribe(listener: (state: unknown, previousState: unknown) => void): () => void;
}

export interface ReportZustandStoreOptions {
  /** The name the MCP server shows the store under, as a pod's `identify` is. */
  identify: string;
}

/**
 * Reports what a Zustand store holds, and every change of it, to the MCP session that
 * is on: `reportZustandStore(useCart, { identify: 'Cart' })`. Returns the function that
 * ends it.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the store. A function the store holds beside its data (an action)
 * is written as its name, and never called. Zustand names no action for a change, so
 * the server shows what changed and not who asked for it.
 */
export function reportZustandStore(
  store: ZustandStore,
  options: ReportZustandStoreOptions,
): () => void {
  const stateReport = reportState('zustand', options.identify, () => store.getState());
  const unsubscribe = store.subscribe(() => stateReport.reportChange());
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
