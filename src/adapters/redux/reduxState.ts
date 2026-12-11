import { isSessionOn, reportState } from '../reportedState';
import {
  actionToReport,
  sanitizeAction,
  type ReduxAction,
  type ReduxReporterOptions,
} from './reduxOptions';

/** The labels of one store: its state, and the results of its selectors. */
export interface ReduxStateReport {
  /**
   * Reports the state an action left, with that action; for a change no action made
   * (`undefined`), only if what is reported changed, or if `sameObject` says the state
   * is the object it was (the server then finds whether its content changed in place).
   * With `isTakingLabels`, both labels are reported, changed or not: the store takes them
   * back from another store of its reporter, and the server is to show its state and its
   * selectors' results alike.
   */
  reportAction(
    action: ReduxAction | undefined,
    stateLeft: unknown,
    sameObject?: true,
    isTakingLabels?: boolean,
  ): void;
  /** Reports that the chain threw for something dispatched, as `actionSanitizer` returns it. */
  reportFailure(dispatched: unknown, error: unknown): void;
  stopReporting(): void;
}

/** What no value is: what a label shows before anything was reported. */
const NOTHING_SHOWN: unknown = {};

/** `true` when the two hold the same values under the same keys (`Object.is`), one level deep. */
function isShallowEqual(first: unknown, second: unknown): boolean {
  if (typeof first !== 'object' || !first || typeof second !== 'object' || !second) {
    return false;
  }
  const keys = Object.keys(first);
  return (
    keys.length === Object.keys(second).length &&
    keys.every((key) =>
      Object.is((first as Record<string, unknown>)[key], (second as Record<string, unknown>)[key]),
    )
  );
}

/**
 * `true` when a state after an action is the very object it was before, or holds the
 * very same top-level values: no reference a subscriber compares has changed. (The
 * `combineReducers` of Redux 1 and 2 returns a new object for every action; from Redux 3
 * on it returns the same one when no slice changed.) Never for a number or a string,
 * which nothing can change in place.
 */
export function isSameState(stateBefore: unknown, stateAfter: unknown): boolean {
  const isObject = typeof stateAfter === 'object' && stateAfter !== null;
  return (isObject && stateBefore === stateAfter) || isShallowEqual(stateBefore, stateAfter);
}

/**
 * Connects the labels of one store. `readState` returns what the store holds now; a
 * report shows the state its action left (`reportAction`), which the store may have
 * moved past when the report is made. Nothing of the app's (the options' functions,
 * the selectors) runs while no session is on.
 */
export function reportReduxState<State>(
  options: ReduxReporterOptions<State>,
  readState: () => unknown,
): ReduxStateReport {
  const { identify, stateSanitizer, selectors } = options;
  const sanitize = (state: unknown): unknown =>
    stateSanitizer ? stateSanitizer(state as State) : state;

  let isReporting = true;
  /** `true` while `reportAction` reports: the labels then show `stateOfReport`. */
  let isReportingAction = false;
  let stateOfReport: unknown;
  /** What the store's label shows: a change no action made is compared with it. */
  let valueShown = NOTHING_SHOWN;
  let stateOfResults = NOTHING_SHOWN;
  let results: Record<string, unknown> = {};

  const stateReport = reportState('redux', identify, () => {
    if (!isReportingAction) {
      // (Cleared first: a sanitizer that throws leaves the label showing nothing new)
      valueShown = NOTHING_SHOWN;
      valueShown = sanitize(readState());
    }
    return valueShown;
  });

  /** Runs the selectors on a state they have not seen; `true` if a result changed. */
  function runSelectors(state: unknown): boolean {
    if (state === stateOfResults) {
      return false;
    }
    let hasChanged = stateOfResults === NOTHING_SHOWN;
    const resultsBefore = results;
    stateOfResults = state;
    results = {};
    for (const name in selectors) {
      try {
        results[name] = selectors[name](state as State);
      } catch (error) {
        // One selector that throws hides neither the others nor the store
        results[name] = error;
      }
      hasChanged ||= !Object.is(results[name], resultsBefore[name]);
    }
    return hasChanged;
  }

  const selectorsReport =
    selectors &&
    reportState('redux', `${identify} selectors`, () => {
      runSelectors(isReportingAction ? stateOfReport : readState());
      return results;
    });

  return {
    reportAction(action, stateLeft, sameObject, isTakingLabels) {
      if (!isReporting) {
        return;
      }
      if (!isSessionOn()) {
        // Nothing to tell, but a store that changes takes its labels back all the same
        stateReport.reportChange();
        selectorsReport?.reportChange();
        return;
      }
      const actionReported = action && actionToReport(options, action, stateLeft as State);
      isReportingAction = true;
      stateOfReport = stateLeft;
      try {
        const value = sanitize(stateLeft);
        // A change no action made, or an action left out, is reported only if what is
        // reported changed. (A sanitizer may return a new object that holds what the
        // last one held, and the `combineReducers` of Redux 1 and 2 returns one for
        // every action: compared shallowly then. Without either, the store's own
        // comparison is kept, a new state)
        const isUnchanged =
          Object.is(value, valueShown) ||
          ((stateSanitizer !== undefined || action !== undefined) &&
            isShallowEqual(value, valueShown));
        // (A state that is the same object with no action is a store's listener told of
        // a dispatch: reported, so that the server finds whether it was changed in place)
        const isOfSameObject = sameObject && action === undefined;
        if (actionReported !== undefined || !isUnchanged || isTakingLabels || isOfSameObject) {
          valueShown = value;
          stateReport.reportChange(actionReported, undefined, sameObject);
        }
      } catch {
        // A sanitizer that throws: this report is not made, and the selectors' is
      }
      if (selectorsReport && (runSelectors(stateLeft) || isTakingLabels)) {
        selectorsReport.reportChange(actionReported);
      }
      isReportingAction = false;
    },
    reportFailure(dispatched, error) {
      // (The sanitizer is the app's: called only for a session)
      if (isSessionOn()) {
        stateReport.reportFailure(error, sanitizeAction(options, dispatched));
      }
    },
    stopReporting() {
      isReporting = false;
      stateReport.stopReporting();
      selectorsReport?.stopReporting();
    },
  };
}
