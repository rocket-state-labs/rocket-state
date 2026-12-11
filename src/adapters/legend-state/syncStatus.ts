import { isSessionOn, reportState } from '../reportedState';
import type { LegendObservable } from './reportLegendObservable';

/**
 * The sync state of a reported observable, under a label of its own: its flags, and
 * Legend-State's pending list, which it keeps behind a function (`getPendingChanges()`).
 */

/**
 * The flags reported, where the sync state has them: version 3's, then those only
 * versions 1 and 2 have. Its functions, and its counters of loads under way
 * (`numPendingLocalLoads`, `numPendingRemoteLoads`), are not state of the app.
 */
const SYNC_STATE_FLAGS = [
  'isPersistLoaded',
  'isLoaded',
  'isPersistEnabled',
  'isSyncEnabled',
  'isGetting',
  'isSetting',
  'numPendingGets',
  'numPendingSets',
  'lastSync',
  'error',
  'isLoadedLocal',
  'isLoadedRemote',
  'isEnabledLocal',
  'isEnabledRemote',
  'remoteError',
  'dateModified',
];

/** One entry of the pending list, as Legend-State keeps it (with fields of its own beside). */
interface PendingEntry {
  p: unknown;
  v: unknown;
}

/**
 * The pending list by Legend-State's path (`items/1`), each entry as `{ previous, value }`.
 * `getPendingChanges()` only returns the list, in every release.
 */
function readPendingChanges(syncStateValue: Record<string, unknown>): Record<string, unknown> {
  const getPendingChanges = syncStateValue['getPendingChanges'];
  const pendingList =
    typeof getPendingChanges === 'function'
      ? (getPendingChanges() as Record<string, PendingEntry> | undefined)
      : undefined;
  const pendingChanges: Record<string, unknown> = {};
  for (const path in pendingList ?? {}) {
    const entry = (pendingList as Record<string, PendingEntry>)[path];
    // (By their names as strings: the build's shortened names avoid every name a
    // property is given in the code, and two of one letter would shift them all)
    pendingChanges[path] = { previous: entry['p'], value: entry['v'] };
  }
  return pendingChanges;
}

/**
 * The pending list as text, to tell whether it is another than the one last reported, or
 * `undefined` for one JSON cannot write (one that contains itself), which is taken to be
 * another. (Not the wire's own writer: importing it here would change the build of the
 * engine's entries)
 */
function writtenAs(pendingChanges: Record<string, unknown>): string | undefined {
  try {
    return JSON.stringify(pendingChanges, (_key, value: unknown) => {
      if (typeof value === 'bigint') {
        return `${value}n`;
      }
      return value instanceof Map || value instanceof Set ? Array.from(value) : value;
    });
  } catch {
    return undefined;
  }
}

export interface SyncStatusReport {
  /** Looks at the pending list again after the data changed, once Legend-State has filled it. */
  checkPendingChangesSoon(): void;
  stop(): void;
}

export function reportSyncStatus(label: string, syncState: LegendObservable): SyncStatusReport {
  /** The pending list as it was last reported, as the wire writes it. */
  let pendingChangesReported: string | undefined;
  let pendingCheck: ReturnType<typeof setTimeout> | undefined;

  const statusReport = reportState('legend', label, () => {
    const syncStateValue = syncState.peek() as Record<string, unknown>;
    const status: Record<string, unknown> = {};
    for (const flag of SYNC_STATE_FLAGS) {
      if (flag in syncStateValue) {
        status[flag] = syncStateValue[flag];
      }
    }
    status.pendingChanges = readPendingChanges(syncStateValue);
    pendingChangesReported = writtenAs(status.pendingChanges as Record<string, unknown>);
    return status;
  });
  const stopListening = syncState.onChange(() => statusReport.reportChange());

  return {
    checkPendingChangesSoon() {
      if (pendingCheck !== undefined || !isSessionOn()) {
        return;
      }
      // Legend-State adds a change to the list after the listeners of the change ran,
      // and in version 3 not before a task later; and while a save waits out its
      // `debounceSet` no flag of the sync state changes. So the list is read a task after
      // the change, and reported only if it is another
      pendingCheck = setTimeout(() => {
        pendingCheck = undefined;
        try {
          const pendingChanges = writtenAs(
            readPendingChanges(syncState.peek() as Record<string, unknown>),
          );
          if (pendingChanges === undefined || pendingChanges !== pendingChangesReported) {
            statusReport.reportChange();
          }
        } catch {
          // A list that cannot be read now is not reported now
        }
      });
    },
    stop() {
      clearTimeout(pendingCheck);
      stopListening();
      statusReport.stopReporting();
    },
  };
}
