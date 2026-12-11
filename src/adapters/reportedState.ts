import { readActiveSession, type ReportToSession } from '../devtools/mcpSender';
import { connectedReports, watchSessions, type ReportCurrentValue } from './sessions';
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
 * reported at once when a session is on, and every session that starts while it is
 * connected is told what it holds then.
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
  // A session that starts later is told what this holds then (`sessions.ts`)
  watchSessions();
  connectedReports.add(reportCurrentValue);
  const sessionNow = readActiveSession();
  if (sessionNow !== undefined) {
    report(sessionNow);
  }

  return {
    reportChange(action, originName) {
      const reportToSession = readActiveSession();
      if (reportToSession === undefined || !connectedReports.has(reportCurrentValue)) {
        return;
      }
      report(reportToSession, action, originName);
    },
    stopReporting() {
      connectedReports.delete(reportCurrentValue);
    },
  };
}
