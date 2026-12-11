import { readActiveSession, type ReportToSession } from '../devtools/mcpSender';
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
   */
  reportChange(action?: unknown, originName?: string): void;
  /** Ends it: the state is read no more. What the server holds of it stays as it is. */
  stopReporting(): void;
}

/** Reports what one connected piece of state holds now, to the session it is given. */
type ReportCurrentValue = (reportToSession: ReportToSession) => void;

/** Everything connected and not stopped yet, in the order it was connected. */
const connectedReports = new Set<ReportCurrentValue>();

/**
 * The session that has been told what every connected piece of state holds. A session
 * may start after the stores were connected (the switch is turned on later, or off and
 * on again), and the server of a new session knows nothing: whoever reports first tells
 * it everything.
 */
let sessionThatKnowsEverything: ReportToSession | undefined;

/**
 * Tells a session that does not have it yet what every connected piece of state holds,
 * but for the one that is about to report itself. `rocketStateMcp.enable()` calls it
 * as the session starts; for a session the DevTools bridge started, the first report
 * of any adapter does.
 */
export function reportEverythingConnected(
  reportToSession: ReportToSession | undefined = readActiveSession(),
  reportAboutToBeMade?: ReportCurrentValue,
): void {
  if (reportToSession === undefined || reportToSession === sessionThatKnowsEverything) {
    return;
  }
  sessionThatKnowsEverything = reportToSession;
  for (const reportCurrentValue of connectedReports) {
    if (reportCurrentValue !== reportAboutToBeMade) {
      reportCurrentValue(reportToSession);
    }
  }
}

/**
 * `true` while a session is on. For an adapter whose library makes it pay to watch a
 * store at all (MobX: a watcher must read all of an observable to hear of its changes):
 * it watches while this is `true`, and not before. Every other adapter only calls
 * `reportChange()`, which costs one comparison while no session is on.
 */
export function isSessionOn(): boolean {
  return readActiveSession() !== undefined;
}

/**
 * Connects one piece of state. `readValue` returns what it holds now, as something
 * JSON can be made of (the session writes it down at once, so a value the library goes
 * on changing in place is safe to return). What it holds as it is connected is
 * reported at once when a session is on, and otherwise as the next session starts.
 */
export function reportState(
  source: AdapterSource,
  identify: string,
  readValue: () => unknown,
): StateReport {
  function report(reportToSession: ReportToSession, action?: unknown, originName?: string): void {
    let value: unknown;
    try {
      value = readValue();
    } catch {
      // A store that cannot be read now is not reported now. Reporting never fails
      // the write it reports, and never the app
      return;
    }
    const event: InstrumentationEvent = { source, identify, value, action };
    if (originName !== undefined) {
      event.origin = originName;
    }
    reportToSession(event, true);
  }

  const reportCurrentValue: ReportCurrentValue = (reportToSession) => report(reportToSession);
  connectedReports.add(reportCurrentValue);
  const sessionNow = readActiveSession();
  if (sessionNow !== undefined) {
    // (A session that began after the others were connected hears of them first)
    reportEverythingConnected(sessionNow, reportCurrentValue);
    report(sessionNow);
  }

  return {
    reportChange(action, originName) {
      const reportToSession = readActiveSession();
      if (reportToSession === undefined || !connectedReports.has(reportCurrentValue)) {
        return;
      }
      reportEverythingConnected(reportToSession, reportCurrentValue);
      report(reportToSession, action, originName);
    },
    stopReporting() {
      connectedReports.delete(reportCurrentValue);
    },
  };
}
