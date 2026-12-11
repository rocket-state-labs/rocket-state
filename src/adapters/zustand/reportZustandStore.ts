import { reportState } from '../reportedState';
import { originOfReset, watchHydrations } from './changeOrigin';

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
 * is on, for a store the app cannot change where it is created (one a library made):
 * `reportZustandStore(useCart, { identify: 'Cart' })`. Returns the function that ends it:
 * while a session is on, the server is told the label ended.
 *
 * Prefer `zustandReporter()`, the middleware, wherever the app creates the store: a
 * store tells its listeners that it changed, never who changed it, so here a change has
 * no action. A change may have an origin:
 *
 * - `persist`: made by a hydration of the `persist` middleware (from Zustand 3.6.5 on),
 *   the first change between `onHydrate` and `onFinishHydration`, `rehydrate()` included.
 *   With synchronous storage (`localStorage`) the store is hydrated as it is created,
 *   before it can be connected: what it reports first already holds what was stored
 *   (but on Zustand 4.2.0 with the `storage` option, which hydrates after a promise even
 *   from synchronous storage, the hydration comes after, with the origin `persist`).
 *   With asynchronous storage, a write of the app made while the hydration waits for
 *   its storage cannot be told from the hydration here: the first change is called
 *   `persist`. A hydration that fails is never said to end, and the first change after
 *   it is called `persist` too. The middleware has neither fault. A hydration that found
 *   nothing stored still writes the state: after the store was connected, it is reported
 *   with the origin `persist` and no change.
 * - `reset`: the store went back to the very object it was created with,
 *   `store.setState(store.getInitialState(), true)` (Zustand 4.5.0 and later).
 *
 * It reports nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the store. A function the store holds beside its data (an action)
 * is written as its name, and never called. Each state is reported once, as the adapter
 * hears of it: a state a listener of the app replaced before the adapter was told of
 * it is not reported. It listens to the store, and to the hydrations of its `persist`
 * middleware, until it is ended.
 */
export function reportZustandStore(
  store: ZustandStore,
  options: ReportZustandStoreOptions,
): () => void {
  const stateReport = reportState('zustand', options.identify, () => store.getState());
  const hydrations = watchHydrations(store);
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
    stateReport.reportChange(
      undefined,
      hydrations?.takeHydration() ? 'persist' : originOfReset(store, stateNow),
    );
  });
  return () => {
    unsubscribe();
    hydrations?.stopWatching();
    stateReport.stopReporting();
  };
}
