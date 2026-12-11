import type { ReduxStateOptions } from './reduxOptions';
import { isSessionOn } from '../reportedState';
import { isSameState, reportReduxState } from './reduxState';

/**
 * The part of a Redux store this function uses. A store of Redux 1.0.0 and later, made
 * with `createStore` or `legacy_createStore`, and one made with the `configureStore` of
 * Redux Toolkit 1.0.3 and later all have it.
 */
export interface ReduxStore<State = unknown> {
  getState(): State;
  subscribe(listener: () => void): () => void;
}

/** `identify`, `stateSanitizer` and `selectors`, as `reduxReporter()` takes them. */
export type ReportReduxStoreOptions<State = unknown> = ReduxStateOptions<State>;

/**
 * Reports what a Redux store holds, and every change of it, to the MCP session that is
 * on, for a store the app cannot add a middleware to (one a library made):
 * `reportReduxStore(store, { identify: 'Shop' })`. Returns the function that ends it:
 * while a session is on, the server is told the label ended (and `<identify> selectors`
 * with it).
 *
 * Prefer `reduxReporter()`, the middleware, wherever the app creates the store: a
 * store tells its listeners that something was dispatched, never what, so the server
 * shows what changed and not which action changed it. A dispatch that changed nothing
 * is not reported, and several actions may be one report. On every store made with
 * Toolkit 2's `configureStore`, which adds `autoBatchEnhancer` unless told not to
 * (`enhancers: (getDefault) => getDefault({ autoBatch: false })`), the listeners hear of
 * the actions tagged `meta.RTK_autoBatch` (most of RTK Query's, a query's `pending`,
 * `fulfilled` and `rejected` among them, and those made with `prepareAutoBatched`)
 * once, later (at the next animation frame by default), and those dispatched until
 * then are one report. (On Toolkit 1.9 the enhancer is the app's to add.) An action
 * is also one report with those a listener subscribed before this function dispatches
 * as it hears of it. An injected slice (`combineSlices().inject()`) is reported with
 * the change of the next action, the first that puts it in the state. What `replaceReducer()` changed is reported as
 * it happens (the middleware hears of it only at the next action). Give a store one of
 * the two, not both: both would report every change.
 *
 * Redux calls a store's listeners after every dispatch, whether the state changed or
 * not. A dispatch after which the state is the very object it was (or holds the same
 * top-level values) is sent while a session is on, with `sameObject`, and the server,
 * which knows what the state held, finds whether its content changed all the same: then
 * a reducer changed it in place, which the app's subscribers did not see, and the event
 * is marked `changedInPlace`; otherwise nothing is shown. So while a session is on, every
 * dispatch writes the state down, as `reduxReporter()` does.
 *
 * `stateSanitizer` chooses what of the state is reported; a change that leaves that
 * the same is not reported. `selectors` reports derived values. Both are called only
 * while a session is on (`ReduxStateOptions`).
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`), and it never
 * throws into the store.
 */
export function reportReduxStore<State>(
  store: ReduxStore<State>,
  options: ReportReduxStoreOptions<State>,
): () => void {
  const stateReport = reportReduxState(options, () => store.getState());
  let stateReported = store.getState();
  const unsubscribe = store.subscribe(() => {
    const stateNow = store.getState();
    // (Without a session the same object tells nothing: only the server can find
    // whether its content changed)
    if (stateNow === stateReported && !isSessionOn()) {
      return;
    }
    const sameObject = isSameState(stateReported, stateNow) || undefined;
    stateReported = stateNow;
    stateReport.reportAction(undefined, stateNow, sameObject);
  });
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
