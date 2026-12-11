import { reportState } from '../reportedState';

/**
 * The part of a Redux store this function uses. A store of Redux 1.0.0 and later, made
 * with `createStore` or `legacy_createStore`, and one made with the `configureStore` of
 * Redux Toolkit 1.0.3 and later all have it.
 */
export interface ReduxStore {
  getState(): unknown;
  subscribe(listener: () => void): () => void;
}

export interface ReportReduxStoreOptions {
  /** The name the MCP server shows the store's state under, as a pod's `identify` is. */
  identify: string;
}

/**
 * Reports what a Redux store holds, and every change of it, to the MCP session that is
 * on, for a store the app cannot add a middleware to (one a library made):
 * `reportReduxStore(store, { identify: 'Shop' })`. Returns the function that ends it.
 *
 * Prefer `reduxReporter()`, the middleware, wherever the app creates the store: a
 * store tells its listeners that something was dispatched, never what, so the server
 * shows what changed and not which action changed it. A dispatch that changed nothing
 * is not reported, and several actions may be one report: with Redux Toolkit's
 * `autoBatchEnhancer`, and an action with those a listener subscribed before this
 * function dispatches as it hears of it. What `replaceReducer()` changed is reported as
 * it happens (the middleware hears of it only at the next action). Give a store one of
 * the two, not both: both would report every change.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`), and it never
 * throws into the store.
 */
export function reportReduxStore(store: ReduxStore, options: ReportReduxStoreOptions): () => void {
  const stateReport = reportState('redux', options.identify, () => store.getState());
  // Redux calls its listeners after every dispatch, whether the state changed or not;
  // its state is never changed in place, so a new state is a new object
  let stateReported = store.getState();
  const unsubscribe = store.subscribe(() => {
    const stateNow = store.getState();
    if (stateNow === stateReported) {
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
