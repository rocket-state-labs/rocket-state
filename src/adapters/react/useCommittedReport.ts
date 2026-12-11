import * as React from 'react';
import type { AdapterSource } from '../../types';
import { reportState, type StateReport } from '../reportedState';

/** What one mounted hook has told the session, from the commit that connected it to its end. */
interface HookReport {
  identify: string;
  /** The value of the last commit that was reported: what a session that starts later is told. */
  reportedValue: unknown;
  /** Its effect was cleaned up in this turn, and React may set it up again before the turn ends. */
  isEnding: boolean;
  stateReport: StateReport;
}

/**
 * Says what led to the value just committed: the action of a reducer hook. Called once
 * for each commit that changed the value, from the effect of the render it commits.
 */
export type DescribeChange = () => unknown;

/** Names where the change just committed came from (`settled`), or `undefined`. Called after `DescribeChange`. */
export type NameOrigin = () => string | undefined;

/**
 * Reports the value a hook holds, as React commits it: from effects, never during a
 * render, which React may throw away (a render that suspends, a transition that is
 * overtaken, the second render of StrictMode) or run on a server. It holds no state of
 * its own, so it never makes the component render. Unmounting ends it, and a new label
 * ends the old one and connects the new one.
 */
export function useCommittedReport(
  source: AdapterSource,
  identify: string,
  committedValue: unknown,
  describeChange?: DescribeChange,
  nameOrigin?: NameOrigin,
): void {
  const hookReportHolder = React.useRef<HookReport | undefined>(undefined);

  // (Only the label connects again: the value of the commit that connects is read here,
  // and every later one is reported by the effect below)
  React.useEffect(() => {
    const hookReport = continueOrConnect(
      hookReportHolder.current,
      source,
      identify,
      committedValue,
    );
    hookReportHolder.current = hookReport;
    return () => endAfterThisTurn(hookReport);
  }, [identify]);

  React.useEffect(() => {
    // (The effect above runs first in every commit, so the report is there)
    const hookReport = hookReportHolder.current as HookReport;
    if (Object.is(hookReport.reportedValue, committedValue)) {
      return;
    }
    const action = describeChange?.();
    hookReport.reportedValue = committedValue;
    hookReport.stateReport.reportChange(action, nameOrigin?.());
  }, [committedValue]);
}

/**
 * StrictMode (in development, from React 18 on) cleans every effect up and sets it up
 * again right after a component mounts, with no render in between. The same hook under
 * the same label then goes on as it was, so the server does not hear of the mount twice.
 */
function continueOrConnect(
  previous: HookReport | undefined,
  source: AdapterSource,
  identify: string,
  committedValue: unknown,
): HookReport {
  if (previous !== undefined && previous.isEnding && previous.identify === identify) {
    previous.isEnding = false;
    return previous;
  }
  const hookReport = { identify, reportedValue: committedValue, isEnding: false } as HookReport;
  // (Added once the report exists: `reportState` reads the value at once when a session is on)
  hookReport.stateReport = reportState(source, identify, () => hookReport.reportedValue);
  return hookReport;
}

/** Ends a report once this turn is over, unless React has set its effect up again by then. */
function endAfterThisTurn(hookReport: HookReport): void {
  hookReport.isEnding = true;
  void Promise.resolve().then(() => {
    if (hookReport.isEnding) {
      hookReport.isEnding = false;
      hookReport.stateReport.stopReporting();
    }
  });
}
