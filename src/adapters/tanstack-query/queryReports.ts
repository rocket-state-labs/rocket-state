import { isSessionOn, reportState, type StateReport } from '../reportedState';
import { describeQueryUpdate } from './queryActions';
import type {
  ReportQueryClientOptions,
  TanStackQuery,
  TanStackQueryCache,
  TanStackQueryCacheEvent,
  TanStackQueryState,
} from './queryClientTypes';
import { buildQueryValue, readStaleness } from './queryValue';

/** One query the adapter has seen while a session was on, and what it last reported of it. */
interface QueryEntry {
  query: TanStackQuery;
  /** `undefined` for a query `shouldReportQuery` left out. */
  stateReport: StateReport | undefined;
  /** The `state` object last reported: the library makes a new one at every change. */
  reportedState: TanStackQueryState | undefined;
  reportedObservers: number;
  reportedStaleness: boolean;
  /** `true` while its report is being connected for an `added` event. */
  isBeingAdded: boolean;
}

export interface QueryReports {
  /** The query cache's listener. */
  hearQueryEvent(event: TanStackQueryCacheEvent): void;
  /** Connects every query of the cache not seen while a session was on. */
  connectMissedQueries(): void;
  /** Ends the label of every query. */
  stopReporting(): void;
}

/**
 * The events that change only what is read of a query beside its state: the number of
 * its observers, and its staleness, which turns with time while it has observers.
 */
const OBSERVER_EVENTS = new Set(['observerAdded', 'observerRemoved', 'observerResultsUpdated']);

/**
 * One label per query, `<identify> <queryHash>`, made as a session first sees the query
 * and ended as the cache removes it. `originOfCall` names the call of the client under
 * way (`trackCalls`), the origin of a report the cache gives none.
 */
export function createQueryReports(
  queryCache: TanStackQueryCache,
  options: ReportQueryClientOptions,
  originOfCall: () => string | undefined,
): QueryReports {
  const entries = new Map<string, QueryEntry>();
  // (Every query of the cache is unseen until a session is on)
  let hasMissedQueries = true;

  function readQuery(entry: QueryEntry): unknown {
    if (entry.isBeingAdded) {
      // The report made as the label is connected is left out: the caller makes it
      // with the action `added` (a value that cannot be read is a report not made)
      throw new Error('Reported with its action by the caller');
    }
    const query = entry.query;
    const state = query.state;
    const observers = query.getObserversCount();
    const isStale = readStaleness(query);
    const value = buildQueryValue(query, observers, isStale, options);
    entry.reportedState = state;
    entry.reportedObservers = observers;
    entry.reportedStaleness = isStale;
    return value;
  }

  function connectQuery(query: TanStackQuery, isAdded: boolean): void {
    let isReported: boolean;
    try {
      isReported = options.shouldReportQuery?.(query) ?? true;
    } catch {
      isReported = false;
    }
    const entry: QueryEntry = {
      query,
      stateReport: undefined,
      reportedState: undefined,
      reportedObservers: 0,
      reportedStaleness: false,
      isBeingAdded: isAdded,
    };
    entries.set(query.queryHash, entry);
    if (!isReported) {
      return;
    }
    const label = `${options.identify} ${query.queryHash}`;
    entry.stateReport = reportState('tanstackQuery', label, () => readQuery(entry));
    if (isAdded) {
      entry.isBeingAdded = false;
      entry.stateReport.reportChange({ type: 'added' }, originOfCall());
    }
  }

  function endQuery(query: TanStackQuery): void {
    const entry = entries.get(query.queryHash);
    if (entry?.query !== query) {
      return;
    }
    entries.delete(query.queryHash);
    entry.stateReport?.stopReporting();
  }

  /**
   * After an observer came or went, or its results were worked out again: a report only
   * if what is shown of the query is not what was last reported. A new `state` object
   * is left to the `updated` event that follows in the same dispatch.
   */
  function reportObservers(entry: QueryEntry, stateReport: StateReport): void {
    const query = entry.query;
    if (query.state !== entry.reportedState) {
      return;
    }
    if (query.getObserversCount() !== entry.reportedObservers) {
      stateReport.reportChange({ type: 'observers' }, originOfCall());
    } else if (readStaleness(query) !== entry.reportedStaleness) {
      stateReport.reportChange({ type: 'stale' }, originOfCall());
    }
  }

  function hearQueryEvent(event: TanStackQueryCacheEvent): void {
    // The library calls this inside its own dispatch, at times during a render: nothing
    // may be thrown into it
    try {
      const query = event.query;
      if (event.type === 'removed') {
        endQuery(query);
        return;
      }
      if (!isSessionOn()) {
        hasMissedQueries = true;
        return;
      }
      // An observer a removed query kept goes on sending events for it
      if (queryCache.get(query.queryHash) !== query) {
        return;
      }
      const entry = entries.get(query.queryHash);
      if (entry === undefined) {
        connectQuery(query, event.type === 'added');
        return;
      }
      const stateReport = entry.stateReport;
      if (stateReport === undefined) {
        return;
      }
      // A state already reported was reported from a write another listener made
      // inside this dispatch
      if (event.type === 'updated' && query.state !== entry.reportedState) {
        const update = describeQueryUpdate(
          event.action as NonNullable<TanStackQueryCacheEvent['action']>,
          query,
          entry.reportedState?.fetchStatus,
        );
        stateReport.reportChange(update.action, update.origin ?? originOfCall());
        return;
      }
      if (OBSERVER_EVENTS.has(event.type)) {
        reportObservers(entry, stateReport);
      }
    } catch {
      // A query that cannot be read now is not reported now
    }
  }

  return {
    hearQueryEvent,
    connectMissedQueries() {
      if (!hasMissedQueries) {
        return;
      }
      hasMissedQueries = false;
      for (const query of queryCache.getAll()) {
        if (!entries.has(query.queryHash)) {
          connectQuery(query, false);
        }
      }
    },
    stopReporting() {
      entries.forEach((entry) => entry.stateReport?.stopReporting());
      entries.clear();
    },
  };
}
