import type { StateReport } from '../reportedState';
import { reportActionsInOrder } from './actionOrder';

/**
 * The part of the middleware API Redux hands every middleware that the reporter uses:
 * every Redux from 1.0.0 on has it, under Redux Toolkit's stores too.
 */
export interface ReduxMiddlewareApi {
  getState(): unknown;
}

export interface ReduxReporterOptions {
  /** The name the MCP server shows the store's state under, as a pod's `identify` is. */
  identify: string;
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
   * Ends the reports of every store the reporter was given to; the store goes on
   * working, and the reporter passes every action on as before. Call it when a store is
   * thrown away while the program goes on: a store made per request on a server, or
   * the store of one test.
   */
  stopReporting(): void;
}

/**
 * `true` for what Redux's reducers take: an object with a `type`. A function (a thunk)
 * or a promise is turned into actions by a middleware further on, and those actions
 * are dispatched again, through the reporter.
 */
function isReduxAction(dispatched: unknown): boolean {
  return (
    typeof dispatched === 'object' &&
    dispatched !== null &&
    (dispatched as { type?: unknown }).type !== undefined
  );
}

/**
 * Reports a Redux store to the MCP session that is on: its state as the store is
 * created, and after every action, the new state with that action. The server shows
 * each action as `redux/<identify>`, with what it changed. A store made with Redux
 * Toolkit's `configureStore` is a Redux store, and is reported the same way:
 *
 * ```ts
 * configureStore({ reducer, middleware: (getDefault) => getDefault().concat(reduxReporter({ identify: 'Shop' })) })
 * createStore(reducer, applyMiddleware(thunk, reduxReporter({ identify: 'Shop' })))
 * ```
 *
 * Put it last, after the thunk middleware and every other one: then what reaches it is
 * what reaches the reducers, however the middleware before it dispatched it. A thunk,
 * a promise, anything that is not an object with a `type`, is passed on and not
 * reported, and whatever the rest of the chain returns is returned untouched. An
 * action a reducer throws for is not reported, and the error is the app's as before.
 *
 * Actions are reported in the order the reducers ran them, each with the state it
 * left, also when one is dispatched while another is still being dispatched (by a
 * store listener, or by a middleware placed after the reporter). An action that changed
 * nothing is placed before the actions dispatched during its own dispatch: whether its
 * reducers ran before them cannot be seen when it changed nothing.
 *
 * `store.replaceReducer()` does not reach a middleware: Redux runs the new reducers
 * past the middleware chain. What they changed is reported, without an action, as the
 * next action reaches the reporter. To have it reported at once, dispatch an action of
 * the app's own right after `replaceReducer()`; or connect the store with
 * `reportReduxStore()` instead, which hears of every change, but of no action.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`), never changes a
 * state or an action, and never throws into the store. Prefer it to
 * `reportReduxStore()`: only a middleware sees the action of each change.
 *
 * It works with Redux 1.0.0 and later and with Redux Toolkit 1.0.3 and later; its types
 * fit those of Redux 4 and 5 and of Redux Toolkit 1 and 2.
 */
export function reduxReporter(options: ReduxReporterOptions): ReduxReporter {
  const storeReports = new Set<StateReport>();

  // Redux gives a middleware its API as the store is created, with the state the
  // reducers began with: the store is connected then
  function middleware(api: ReduxMiddlewareApi) {
    const reportDispatch = reportActionsInOrder(api, options.identify, storeReports);
    return <Dispatched>(next: (action: Dispatched) => unknown) =>
      (action: Dispatched): unknown => {
        if (!isReduxAction(action)) {
          return next(action);
        }
        return reportDispatch(next, action);
      };
  }

  function stopReporting(): void {
    storeReports.forEach((stateReport) => stateReport.stopReporting());
    storeReports.clear();
  }

  return Object.assign(middleware, { stopReporting });
}
