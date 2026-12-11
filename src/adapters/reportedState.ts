import { readActiveSession, type ReportToSession } from '../devtools/mcpSender';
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
   * It does nothing while no session is on, once the report is stopped, and once a
   * newer report took its label over.
   */
  reportChange(action?: unknown, originName?: string): void;
  /**
   * Ends it: the state is read no more, and a session that starts later is not told of
   * it. When a session is on, one last event is sent for the label, with `ended: true`
   * and no value: the server takes the label out of the state it shows, and lists the
   * ending as an event of the label. Calling it again, or on a report a newer one
   * replaced, sends nothing; while no session is on, nothing is sent at all.
   */
  stopReporting(): void;
}

/**
 * What a report does when another live report already has its label (the server keeps
 * one value per label, whichever library reports it):
 * - `'replace'`: it takes the label over. The earlier report goes quiet for good, and
 *   in development a warning says so, once per label.
 * - `'number'`: it is reported as `Label#2` (then `#3`, the lowest number no live
 *   report holds), for something of which several live at once, as the instances of one
 *   component do. The bare label goes to it only when no live report holds it.
 */
export type WhenLabelIsLive = 'replace' | 'number';

/**
 * `true` while a session is on. For an adapter whose library makes it pay to watch a
 * store at all (MobX: a watcher must read all of an observable to hear of its changes):
 * it watches while this is `true`, and not before. Every other adapter only calls
 * `reportChange()`, which costs one comparison while no session is on. It is `false`
 * again once the session ends, which no adapter is told of: one that watches finds it
 * out at the next change.
 */
export function isSessionOn(): boolean {
  return readActiveSession() !== undefined;
}

/**
 * In development only (a bundler leaves both out of a production build): the source
 * each label was last connected by, and the labels a warning was given for, since one
 * warning each is enough to act on.
 */
const labelSources = new Map<string, AdapterSource>();
const warnedLabels = new Set<string>();

/**
 * Connects one piece of state. `readValue` returns what it holds now, as something
 * JSON can be made of (the session writes it down at once, so a value the library goes
 * on changing in place is safe to return); it is called only while a session is on.
 * What it holds as it is connected is reported at once when a session is on, and every
 * session that starts while it is the live report of its label is told what it holds
 * then.
 *
 * One report is live per label, whatever library it reports, since the server keeps one
 * value per label. `whenLabelIsLive` says what this one does when another holds its
 * label (`WhenLabelIsLive`; `'replace'` when not given). A report that was replaced
 * stays quiet for good and is held by nothing here, so what is held is bounded by the
 * labels an app uses, however many stores it makes.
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

  function report(reportToSession: ReportToSession, action?: unknown, originName?: string): void {
    let value: unknown;
    try {
      value = readValue();
    } catch {
      // A store that cannot be read now is not reported now. Reporting never fails
      // the write it reports, and never the app
      return;
    }
    const event: InstrumentationEvent = { source, identify: label, value, action };
    if (originName !== undefined) {
      event.origin = originName;
    }
    reportToSession(event, true);
  }

  warnOfTakeOver(label, source);
  // (Deleted first, so that the label moves to the end: sessions are told of the live
  // reports in the order they were connected)
  liveReports.delete(label);
  // A session that starts later is told what this holds then (`sessions.ts`). The
  // function is also what tells this report from one that took its label over
  watchSessions();
  liveReports.set(label, report);
  const sessionNow = readActiveSession();
  if (sessionNow !== undefined) {
    report(sessionNow);
  }

  return {
    reportChange(action, originName) {
      const reportToSession = readActiveSession();
      if (reportToSession === undefined || liveReports.get(label) !== report) {
        return;
      }
      report(reportToSession, action, originName);
    },
    stopReporting() {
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
 * Tells a developer, once per label, that a report is taking a live label over (called
 * before it does): two stores under one label are most often one store made twice
 * (React's StrictMode, a store made per request, a module run again by hot reload), and
 * the earlier one is reported no more.
 */
function warnOfTakeOver(label: string, source: AdapterSource): void {
  try {
    // (Written out in full, so that a bundler leaves all of it out of a production build;
    // read inside a `try`, so that where there is no `process` nothing is thrown)
    if (process.env.NODE_ENV !== 'production') {
      const earlierSource = labelSources.get(label);
      labelSources.set(label, source);
      if (liveReports.has(label) && !warnedLabels.has(label)) {
        warnedLabels.add(label);
        console.warn(
          `Rocket State: "${label}" was taken over by ${source}; the earlier ${earlierSource} ` +
            `store is no longer reported. Give each store its own label, or stop its report first.`,
        );
      }
    }
  } catch {
    // No `process` here, and no bundler that replaced it: nothing is warned
  }
}
