import { reportActionsInOrder } from './actionOrder';
import { isReduxAction, type ReduxReporterOptions } from './reduxOptions';
import { reportReduxState, type ReduxStateReport } from './reduxState';

/**
 * The part of the middleware API Redux hands every middleware that the reporter uses:
 * every Redux from 1.0.0 on has it, under Redux Toolkit's stores too.
 */
export interface ReduxMiddlewareApi {
  getState(): unknown;
}

/**
 * A Redux middleware that reports the store's state, and every action with the state it
 * left, to the MCP session that is on. Made by `reduxReporter()`.
 *
 * (The dispatch it wraps is generic, not `(action: unknown) => unknown`: Redux 5 passes
 * a middleware a `next` that takes anything, Redux 4 one that takes actions only, and
 * a middleware typed for either one is refused by the other. Redux 3's types, whose
 * middleware must return the very action it is given, refuse it: an app on Redux 3
 * written in TypeScript casts it to `Middleware`)
 */
export interface ReduxReporter {
  (
    api: ReduxMiddlewareApi,
  ): <Dispatched>(next: (action: Dispatched) => unknown) => (action: Dispatched) => unknown;
  /**
   * Ends the reports of every store the reporter was given to: while a session is on,
   * the server is told the label ended, and `<identify> selectors` with it. Each store
   * goes on working, and the reporter passes every action on as before; a store it is
   * given afterwards is reported afresh. Call it when a store is thrown away while the
   * program goes on: a store made per request on a server, or the store of one test.
   */
  stopReporting(): void;
}

/**
 * Reports a Redux store to the MCP session that is on: its state as the store is
 * created, and after every action, the new state with that action. The server shows
 * each action as `redux/<identify>`, with what it changed. A store made with Redux
 * Toolkit's `configureStore` is a Redux store, and is reported the same way:
 *
 * ```ts
 * configureStore({ reducer, middleware: (getDefault) => getDefault().concat(api.middleware, reduxReporter({ identify: 'Shop' })) })
 * createStore(reducer, applyMiddleware(thunk, reduxReporter({ identify: 'Shop' })))
 * ```
 *
 * (Toolkit 1.0.3 to 1.3 take the list itself: `middleware: [...getDefaultMiddleware(),
 * reporter]`; the function came in 1.4.0.)
 *
 * Put it last, after the thunk middleware and every other one: then what reaches it is
 * what reaches the reducers, however the middleware before it dispatched it. With RTK
 * Query it must go after the API's middleware, which hands some of RTK Query's own
 * actions straight to the next middleware. Placed before it, the reporter never sees
 * `api/internalSubscriptions/subscriptionsUpdated` (Toolkit 1.9 and later, sent from a
 * microtask in 1.9 and after 500 ms in 2), and reports its change at the next action,
 * without one; nor, from Toolkit 2.14, `api/config/middlewareRegistered`, whose change
 * it puts down to the query's action dispatched then. A thunk, a promise, anything
 * that is not an object with a `type`, is passed on and not reported, and whatever the
 * rest of the chain returns is returned untouched.
 *
 * When the rest of the chain throws for something dispatched (a reducer that throws,
 * Redux refusing what is not a plain object, a middleware after the reporter, a store
 * listener), that is reported as an event of the label with `error`
 * (`"TypeError: ..."`) and what was dispatched, as `actionSanitizer` returns it, also
 * for an action the options leave out; then the very same error is thrown on, and is
 * the app's as before. An error that goes on out of the dispatches around the one it
 * was thrown in is reported once, for the innermost.
 *
 * An action after which the state is the very object it was before (or holds the same
 * top-level values, as the `combineReducers` of Redux 1 and 2 leaves it) is reported
 * with `sameObject`: if its content changed all the same, a reducer changed it in place,
 * which Redux's documentation calls the most common Redux bug, and the server marks the
 * event `changedInPlace`. A correct reducer, and Toolkit's `createSlice` (Immer), never
 * leave that. An action the options leave out is not checked so.
 *
 * Actions are reported in the order the reducers ran them, each with the state it
 * left, also when one is dispatched while another is still being dispatched (by a
 * store listener, or by a middleware placed after the reporter). An action that changed
 * nothing is placed before the actions dispatched during its own dispatch: whether its
 * reducers ran before them cannot be seen when it changed nothing. Toolkit 2's
 * `configureStore` adds `autoBatchEnhancer`, which delays the store's listeners for
 * actions tagged `meta.RTK_autoBatch` (most of RTK Query's, and those made with
 * `prepareAutoBatched`) and leaves the middleware alone: the reporter reports each of
 * them on its own.
 *
 * `store.replaceReducer()` does not reach a middleware: Redux runs the new reducers
 * past the middleware chain. What they changed is reported, without an action, as the
 * next action reaches the reporter. To have it reported at once, dispatch an action of
 * the app's own right after `replaceReducer()`; or connect the store with
 * `reportReduxStore()` instead, which hears of every change, but of no action. A slice
 * injected with Toolkit 2's `combineSlices().inject()` (or `slice.injectInto()`) changes
 * no state: Toolkit runs no reducer and tells no listener, and the slice is first in
 * the state the next action's reducers leave. It is reported there, as that action's
 * change, as the store holds it; an action of the app's own dispatched right after
 * `inject()` is the one that reports it.
 *
 * `actionsDenylist`, `actionsAllowlist`, `predicate`, `actionSanitizer` and
 * `stateSanitizer` quiet the reports, as the Redux DevTools options of those names
 * quiet the DevTools; `selectors` reports derived values (`ReduxReporterOptions`).
 * The app's functions among them are called only while a session is on.
 *
 * One reporter is for one store: to report several, give each a reporter of its own,
 * with a label of its own. Given to more than one store, it reports each under the one
 * label, and the server shows the store that was made or changed last; in development
 * a warning says so, once per label (for the first three labels of a program).
 * That is what a store made again needs: a module run
 * again by hot reload, a `makeStore()` per request, or a store made in a `useState`
 * initializer under React's StrictMode, which React makes twice and keeps one of. The
 * reporter holds no list of the stores, only the one shown: a store thrown away is let
 * go of. For a store made per request on a server, make a reporter with the store, and
 * call its `stopReporting()` when the store is thrown away.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`), never changes a
 * state or an action, and never throws into the store. Prefer it to
 * `reportReduxStore()`: only a middleware sees the action of each change.
 *
 * It works with Redux 1.0.0 and later and with Redux Toolkit 1.0.3 and later; its types
 * fit those of Redux 4 and 5 and of Redux Toolkit 1 and 2.
 */
export function reduxReporter<State = unknown>(
  options: ReduxReporterOptions<State>,
): ReduxReporter {
  /**
   * Read by every store given since the reporter was made or last stopped: set by
   * `stopReporting()`, which makes a new one for the stores given after. (A flag the
   * stores read, not a list of them: the reporter holds none of them but the one shown)
   */
  let reporting = { isStopped: false };
  /** The report of the store the labels show: the one given or changed last. */
  let reportShown: ReduxStateReport | undefined;

  // Redux gives a middleware its API as the store is created, with the state the
  // reducers began with: the store is connected then, and takes the labels
  function middleware(api: ReduxMiddlewareApi) {
    const storeReporting = reporting;
    const stateReport = reportReduxState(options, () => api.getState());
    reportShown = stateReport;
    const reportDispatch = reportActionsInOrder(
      api,
      (action, stateLeft, sameObject) => {
        if (storeReporting.isStopped) {
          return;
        }
        // A store that changes while another store of the reporter is shown takes both
        // labels back: its state and its selectors' results are shown together
        const isTakingLabels = reportShown !== stateReport;
        reportShown = stateReport;
        stateReport.reportAction(action, stateLeft, sameObject, isTakingLabels);
      },
      (dispatched, error) => {
        if (!storeReporting.isStopped) {
          stateReport.reportFailure(dispatched, error);
        }
      },
    );
    return <Dispatched>(next: (action: Dispatched) => unknown) =>
      (action: Dispatched): unknown =>
        reportDispatch(next as (dispatched: unknown) => unknown, action, isReduxAction(action));
  }

  function stopReporting(): void {
    reporting.isStopped = true;
    reporting = { isStopped: false };
    // The store shown holds the labels, unless a report of something else took them: it
    // ends them. The others are quiet, and stay so
    reportShown?.stopReporting();
    reportShown = undefined;
  }

  return Object.assign(middleware, { stopReporting });
}
