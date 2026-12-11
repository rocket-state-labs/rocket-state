import * as React from 'react';
import type { AdapterSource } from '../../types';
import { reportState, type StateReport } from '../reportedState';

/** What one mounted hook has told the session, from the commit that connected it to its end. */
interface HookReport {
  identify: string;
  /** The value of the last commit that was reported: what a session that starts later is told. */
  reportedValue: unknown;
  stateReport: StateReport;
}

/**
 * The reports whose effect was cleaned up in this turn and not set up again (React may
 * still do so before the turn ends): each ends when the turn is over, or as soon as
 * another hook connects under its label.
 */
const reportsEnding = new Set<HookReport>();

/**
 * Says what led to the value just committed: the action of a reducer hook. Called once
 * for each commit that changed the value, from the effect of the render it commits.
 */
export type DescribeChange = () => unknown;

/**
 * Names where the change just committed came from (the component that made the call,
 * `settled`), or `undefined`. Called after `DescribeChange`.
 */
export type NameOrigin = () => string | undefined;

/**
 * Reports the value a hook holds, as React commits it: from effects, never during a
 * render, which React may throw away (a render that suspends, a transition that is
 * overtaken, the second render of StrictMode) or run on a server. It holds no state of
 * its own, so it never makes the component render. Unmounting ends it (the server is
 * told the label ended), and a new label ends the old one and connects the new one.
 *
 * Several mounted instances of one component under one label are all live at once, so
 * they are reported apart (`'number'`): the first under the label, the next as `Row#2`.
 */
export function useCommittedReport(
  source: AdapterSource,
  identify: string,
  committedValue: unknown,
  describeChange?: DescribeChange,
  nameOrigin?: NameOrigin,
): void {
  // (React DevTools shows the hook under its label; it does nothing outside DevTools)
  React.useDebugValue(identify);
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
 * the same label then goes on as it was, so the server hears neither of the mount twice
 * nor of an ending; nor does the label it was given (`Row#2`) change.
 */
function continueOrConnect(
  previous: HookReport | undefined,
  source: AdapterSource,
  identify: string,
  committedValue: unknown,
): HookReport {
  if (previous !== undefined && previous.identify === identify && reportsEnding.delete(previous)) {
    return previous;
  }
  // A hook that unmounted in this commit, or left this label, holds it until the turn is
  // over: it ends now, so that the hook that took its place takes the label, and not
  // the label with a number. (From React 17 on, React cleans up every effect of a commit
  // before it sets any up, so none of them is set up again after this. React 16 cleans
  // up and sets up one component after another: a label two components swap in one
  // commit is numbered there)
  for (const hookReportEnding of reportsEnding) {
    if (hookReportEnding.identify === identify) {
      endNow(hookReportEnding);
    }
  }
  const hookReport = { identify, reportedValue: committedValue } as HookReport;
  // (Added once the report exists: `reportState` reads the value at once when a session is on)
  hookReport.stateReport = reportState(source, identify, () => hookReport.reportedValue, 'number');
  return hookReport;
}

/** Ends a report once this turn is over, unless React has set its effect up again by then. */
function endAfterThisTurn(hookReport: HookReport): void {
  reportsEnding.add(hookReport);
  void Promise.resolve().then(() => {
    if (reportsEnding.has(hookReport)) {
      endNow(hookReport);
    }
  });
}

/** Ends a report: while a session is on, the server is told its label ended. */
function endNow(hookReport: HookReport): void {
  reportsEnding.delete(hookReport);
  hookReport.stateReport.stopReporting();
}
