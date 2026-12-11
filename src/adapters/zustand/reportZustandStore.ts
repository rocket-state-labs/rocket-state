import { reportState } from '../reportedState';

/**
 * The part of a Zustand store this adapter uses. From Zustand 3 on, a store made with
 * `create()` (the hook) and one made with `createStore()` (`zustand/vanilla`) both have
 * it; before Zustand 3, `create()` returns `[useStore, api]`, and `api` has it.
 *
 * It works with Zustand 0.0.1 and later: every release up to 5.1.0 was run, but 1.0.5,
 * which was published without its files. (The hook of Zustand 3.0.0 to 3.5.3 needs
 * `@babel/runtime` installed beside it, or a global `regeneratorRuntime`, in any app.)
 *
 * The listener takes no argument: what Zustand hands it changed between versions (the
 * state, a slice of it, the state before), and a listener that asks for more than a
 * version hands over is refused by that version's types. The adapter reads the store.
 */
export interface ZustandStore {
  getState(): unknown;
  subscribe(listener: () => void): () => void;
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
 * It reports nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the store. A function the store holds beside its data (an action)
 * is written as its name, and never called. Zustand names no action for a change, so
 * the server shows what changed and not who asked for it. Each state is reported once,
 * as the adapter hears of it: a state a listener of the app replaced before the adapter
 * was told of it is not reported.
 */
export function reportZustandStore(
  store: ZustandStore,
  options: ReportZustandStoreOptions,
): () => void {
  const stateReport = reportState('zustand', options.identify, () => store.getState());
  // A listener of the app called before this one that writes to the store has this one
  // told of that write first, and of the change it reacted to after, when the store
  // holds the later state, already reported. Zustand announces a change only with
  // a new state (a new object, or another primitive by `Object.is`, as Zustand 4 and
  // later compare), so the state reported last, again, is no change
  let stateReported = store.getState();
  const unsubscribe = store.subscribe(() => {
    const stateNow = store.getState();
    if (Object.is(stateNow, stateReported)) {
      return;
    }
    stateReported = stateNow;
    stateReport.reportChange();
  });
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
