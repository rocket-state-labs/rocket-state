import { readActiveSession, type ReportToSession } from '../devtools/mcpSender';
import { describeError } from './errorEvents';
import { liveReports, watchSessions } from './sessions';
import type { AdapterSource, InstrumentationEvent } from '../types';

/**
 * What every adapter builds on: one piece of another library's state (a store, an
 * atom, an observable, the value a hook holds), reported to the MCP server under a
 * label, as a labelled pod is.
 *
 * This module and the sender it reports to reach nothing of the engine: an app that
 * keeps its state elsewhere loads no pod, no satellite and no tracking with an adapter
 * (`tests/dist/adaptersStripped.mjs`).
 */
export interface StateReport {
  /**
   * Call it when the library says the state changed. `action` is what the library names
   * as the cause, where it has such a thing (a Redux action, the action a reducer hook
   * was given); `originName` says where the write came from, where the library knows.
   * A report that does not hold its label (another connected under it later, or changed
   * later) takes it back here, whether or not a session is on: the thing that changes is
   * the thing in use. Then, while a session is on, the change is reported. It does
   * nothing once the report is stopped.
   *
   * `sameObject` is for a library whose state is replaced, never changed in place (Redux):
   * `true` when the state after the change is the very object it was before. If its
   * content changed all the same, the server marks the event as a change made in place,
   * which the library's subscribers miss.
   */
  reportChange(action?: unknown, originName?: string, sameObject?: true): void;
  /**
   * Tells the session that is on that something this store was asked to do threw: an
   * event of its label with `error` (`"TypeError: x is undefined"`, never the stack) and
   * the `action` that failed, which changes nothing of its state. It does not take the
   * label from another report, sends nothing once the report is stopped or while no
   * session is on, and never throws.
   */
  reportFailure(error: unknown, action?: unknown): void;
  /**
   * Ends it: the state is read no more, and it never takes its label again. If it holds
   * its label, the label ends: while a session is on, one last event is sent for it,
   * with `ended: true` and no value, and the server takes the label out of the state it
   * shows and lists the ending as an event of the label. A report that does not hold its
   * label sends nothing, and calling it again sends nothing.
   */
  stopReporting(): void;
}

/**
 * What a report does when another live report already has its label (the server keeps
 * one value per label, whichever library reports it):
 * - `'replace'`: it takes the label, and the other goes quiet: neither reported nor told
 *   to a session that starts later. A quiet one that changes takes the label back
 *   (`reportChange`), and the other goes quiet in turn: the label shows the one that
 *   connected or changed last. In development a warning says so, once per label, for the
 *   first three labels of a program and then once that more are not listed (`warnOfTakeOver`).
 * - `'number'`: it is reported as `Label#2` (then `#3`, the lowest number no live
 *   report holds), for something of which several live at once, as the instances of one
 *   component do. The bare label goes to it only when no live report holds it.
 */
export type WhenLabelIsLive = 'replace' | 'number';

/**
 * `true` while a session is on. For an adapter whose library makes it pay to watch a
 * store at all (MobX: a watcher must read all of an observable to hear of its changes):
 * it watches while this is `true`, and not before. Every other adapter only calls
 * `reportChange()`, which costs a lookup while no session is on. It is `false`
 * again once the session ends, which no adapter is told of: one that watches finds it
 * out at the next change.
 */
export function isSessionOn(): boolean {
  return readActiveSession() !== undefined;
}

/**
 * In development only (a bundler leaves both out of a production build): the source
 * that each label was last taken by, and the labels a warning was given for, since one
 * warning each is enough to act on.
 */
const labelSources = new Map<string, AdapterSource>();
const warnedLabels = new Set<string>();

/** How many labels are warned of by name in a program; one more warning says the rest are not. */
const MOST_LABELS_WARNED = 3;

/**
 * Connects one piece of state. `readValue` returns what it holds now, as something
 * JSON can be made of (the session writes it down at once, so a value the library goes
 * on changing in place is safe to return); it is called only while a session is on.
 * What it holds as it is connected is reported at once when a session is on, and every
 * session that starts while it holds its label is told what it holds then.
 *
 * One report holds a label at a time, whatever library it reports, since the server
 * keeps one value per label. `whenLabelIsLive` says what this one does when another
 * holds its label (`WhenLabelIsLive`; `'replace'` when not given): with `'replace'`, the
 * label belongs to the report that connected last until another report under it
 * changes, which takes it. Only the holder ends the label as it is stopped; a quiet
 * report that changes after that makes the label live again. A report that does not
 * hold its label is not held here: only the library's subscription holds it, so a store
 * thrown away goes with its report, and what is held here is bounded by the labels an
 * app uses, however many stores it makes.
 */
export function reportState(
  source: AdapterSource,
  identify: string,
  readValue: () => unknown,
  whenLabelIsLive?: WhenLabelIsLive,
): StateReport {
  let label = identify;
  for (let number = 2; whenLabelIsLive === 'number' && liveReports.has(label); number += 1) {
    label = `${identify}#${number}`;
  }

  function report(
    reportToSession: ReportToSession,
    action?: unknown,
    originName?: string,
    sameObject?: true,
  ): void {
    let value: unknown;
    try {
      value = readValue();
    } catch {
      // A store that cannot be read now is not reported now. Reporting never fails
      // the write it reports, and never the app
      return;
    }
    const event: InstrumentationEvent = { source, identify: label, value, action, sameObject };
    if (originName !== undefined) {
      event.origin = originName;
    }
    reportToSession(event, true);
  }

  let isStopped = false;

  /** Makes this the live report of its label. */
  function takeLabel(): void {
    warnOfTakeOver(label, source);
    // (Deleted first, so that the label moves to the end: sessions are told of the live
    // reports in the order each took its label)
    liveReports.delete(label);
    // A session that starts later is told what this holds then (`sessions.ts`). The
    // function is also what tells this report from another under its label
    watchSessions();
    liveReports.set(label, report);
  }

  takeLabel();
  const sessionNow = readActiveSession();
  if (sessionNow !== undefined) {
    report(sessionNow);
  }

  return {
    reportChange(action, originName, sameObject) {
      if (isStopped) {
        return;
      }
      if (liveReports.get(label) !== report) {
        takeLabel();
      }
      const reportToSession = readActiveSession();
      if (reportToSession !== undefined) {
        report(reportToSession, action, originName, sameObject);
      }
    },
    reportFailure(error, action) {
      // (No value: the state is as the last report left it. The text is made only
      // when a session is on: an optional call does not read its arguments otherwise)
      if (!isStopped) {
        readActiveSession()?.(
          { source, identify: label, action, error: describeError(error) },
          false,
        );
      }
    },
    stopReporting() {
      isStopped = true;
      if (liveReports.get(label) !== report) {
        return;
      }
      liveReports.delete(label);
      // (Sent as no change of state: it carries no value, and the server takes the label
      // out of the state it shows)
      readActiveSession()?.({ source, identify: label, ended: true }, false);
    },
  };
}

/**
 * Tells a developer, once per label, that a report is taking a label another holds
 * (called before it does). Two stores under one label are most often one store made
 * twice (a `useState` initializer under React's StrictMode, a store made per request, a
 * module run again by hot reload), of which one is in use: the label shows the one that
 * changed last. Three labels are named at most in a program: the fourth gets one last
 * warning, that further labels reported twice are not listed, and then nothing is said
 * (two TanStack Query clients under one label report each query twice: hundreds of labels).
 */
function warnOfTakeOver(label: string, source: AdapterSource): void {
  try {
    // (Written out in full, so that a bundler leaves all of it out of a production build;
    // read inside a `try`, so that where there is no `process` nothing is thrown)
    if (process.env.NODE_ENV !== 'production') {
      const earlierSource = labelSources.get(label);
      labelSources.set(label, source);
      if (
        liveReports.has(label) &&
        !warnedLabels.has(label) &&
        warnedLabels.size <= MOST_LABELS_WARNED
      ) {
        warnedLabels.add(label);
        console.warn(
          warnedLabels.size > MOST_LABELS_WARNED
            ? `Rocket State: "${label}" is reported by two stores as well (${earlierSource}, ` +
                `then ${source}); further labels reported twice are no longer listed.`
            : `Rocket State: two stores are reported as "${label}" (${earlierSource}, then ` +
                `${source}); the server shows the one that changed last. Give each its own ` +
                `label, or stop reporting the one not in use. (Under React's StrictMode, a ` +
                `store made in a useState initializer is made twice.)`,
        );
      }
    }
  } catch {
    // No `process` here, and no bundler that replaced it: nothing is warned
  }
}
