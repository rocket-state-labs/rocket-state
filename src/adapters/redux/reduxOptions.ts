/**
 * The options of the Redux adapter. Those that quiet the reports are named, and read, as
 * the Redux DevTools extension names and reads its own, so that one object can be
 * handed to both.
 */

/** An action, as the options are handed it: a Redux action, with its fields. */
export interface ReduxAction {
  readonly type: unknown;
  readonly [field: string]: unknown;
}

/** What both ways of connecting a store take. */
export interface ReduxStateOptions<State = unknown> {
  /** The name the MCP server shows the store's state under, as a pod's `identify` is. */
  identify: string;
  /**
   * What of the state is reported: `(state) => ({ ...state, api: undefined })` leaves
   * a large cache out, `(state) => state.cart` reports one slice. Called for every
   * report, and only while a session is on. A report it throws for is not made (the
   * next one sends the state then). Without it, the whole state is reported.
   */
  stateSanitizer?(state: State): unknown;
  /**
   * Named selectors, `{ total: selectCartTotal }` or a slice's `selectors` as they are,
   * whose results are reported as one more state, under the store's label followed by
   * ` selectors` (`Shop selectors`, whose paths read `Shop selectors.total`). Each is
   * called as `selector(state)` with the store's state when that state is a new
   * object (Redux 1 and 2's `combineReducers` makes one at every action), and only
   * while a session is on; the results are reported, with the action that
   * changed the state, when one of them changed (`Object.is`).
   *
   * A memoized selector costs a comparison; one that is not runs its work at every
   * change of the state, and one that returns a new object or array each time is
   * reported at every change. A selector that throws (Toolkit 2's selector of a slice
   * not injected yet) is reported as the error it threw, `{ __type: 'Error' }` on the
   * wire, beside the others' results. Name selectors that take the state alone: under
   * Reselect 4 (Toolkit 1) a selector remembers one call, and the reporter's
   * `selector(state)` evicts a component's `selector(state, id)`. Reselect 5's checks
   * in development run at a selector's first call, which may now be the reporter's.
   */
  selectors?: Readonly<Record<string, (state: State) => unknown>>;
}

/**
 * The options of `reduxReporter()`, the middleware, which sees every action.
 *
 * An action left out by `actionsDenylist`, `actionsAllowlist` or `predicate` still
 * moves the reported state forward, so the server's state is never stale: what it
 * changed is reported at once, without an action, so that no change is put down to an
 * action that did not make it; if it changed nothing of what is reported
 * (`stateSanitizer`), nothing is reported. With both, RTK Query is quiet:
 * `{ actionsDenylist: 'api/', stateSanitizer: (state) => ({ ...state, api: undefined }) }`.
 * Each is called only while a session is on; one that throws keeps the action in, as
 * it is.
 */
export interface ReduxReporterOptions<State = unknown> extends ReduxStateOptions<State> {
  /**
   * Actions left out: a pattern, or a list of them, matched as the DevTools match it
   * against an action's `type` (a string type only): anywhere in it, the list joined
   * with `|`. `'api/'` leaves out every action of an RTK Query API named `api`.
   */
  actionsDenylist?: string | readonly string[];
  /** The only actions reported, matched the same way; when given, the denylist is not read. */
  actionsAllowlist?: string | readonly string[];
  /** Whether an action is reported, given the state the action left: `false` leaves it out. */
  predicate?(state: State, action: ReduxAction): boolean;
  /**
   * The action to report in place of the one dispatched, as `(action) => ({ type:
   * action.type })`: an action that carries the whole state (`persist/REHYDRATE`, the
   * `HYDRATE` of next-redux-wrapper) would otherwise be written twice in its event.
   */
  actionSanitizer?(action: ReduxAction): unknown;
}

/** A list of patterns as one, as the DevTools join it. */
const patternOf = (patterns: string | readonly string[]): string =>
  typeof patterns === 'string' ? patterns : patterns.join('|');

/**
 * The action to report for one that was dispatched (`actionSanitizer`'s), or
 * `undefined` for one the options leave out.
 */
export function actionToReport<State>(
  options: ReduxReporterOptions<State>,
  action: ReduxAction,
  stateLeft: State,
): unknown {
  const { actionsAllowlist, actionsDenylist, predicate, actionSanitizer } = options;
  const { type } = action;
  try {
    // (A pattern that is not one throws here, and keeps the action in)
    if (actionsAllowlist !== undefined && typeof type === 'string') {
      if (!type.match(patternOf(actionsAllowlist))) {
        return undefined;
      }
    } else if (
      actionsDenylist !== undefined &&
      typeof type === 'string' &&
      type.match(patternOf(actionsDenylist))
    ) {
      return undefined;
    }
    if (predicate && !predicate(stateLeft, action)) {
      return undefined;
    }
    return actionSanitizer ? actionSanitizer(action) : action;
  } catch {
    return action;
  }
}
