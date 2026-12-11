import { isSessionOn, reportState } from '../reportedState';
import type { TanStackQueryCache, TanStackQueryClient } from './queryClientTypes';

/**
 * `trackCalls`: the calls of the client that change queries, each noted as it runs. The
 * cache says what happened to a query, never which call of the app made it happen, and a
 * call whose filters match no query makes the cache say nothing at all.
 */

/** The methods noted. `setQueriesData` calls `setQueryData` once per query it matched. */
const TRACKED_METHODS = [
  'invalidateQueries',
  'refetchQueries',
  'resetQueries',
  'removeQueries',
  'cancelQueries',
  'setQueryData',
  'setQueriesData',
];

/** How many of the latest calls the label holds. */
const CALLS_SHOWN = 20;

/** The plain fields of query filters that are shown. */
const FILTER_FIELDS = ['queryKey', 'exact', 'type', 'refetchType', 'stale'];

export interface CallTracking {
  /** The tracked method running right now, if any. */
  methodUnderWay(): string | undefined;
  /** Puts back every method still wrapped, and ends the label. */
  stopTracking(): void;
}

type ClientMethod = (this: unknown, ...callArguments: unknown[]) => unknown;

/**
 * The filters a call was given, as one object: TanStack Query 4 also takes a query key
 * first and the filters after it (`invalidateQueries(['todos'], { exact: true })`), and
 * `setQueryData` takes a key, which names one query exactly.
 */
function readFilters(method: string, callArguments: unknown[]): Record<string, unknown> {
  const [first, second] = callArguments;
  if (method === 'setQueryData') {
    return { queryKey: first, exact: true };
  }
  if (Array.isArray(first)) {
    return { ...(second as object | undefined), queryKey: first };
  }
  return { ...(first as object | undefined) };
}

/** The plain part of the filters; a `predicate` is noted as there, and never called. */
function describeFilters(filters: Record<string, unknown>): Record<string, unknown> {
  const described: Record<string, unknown> = {};
  for (const field of FILTER_FIELDS) {
    if (filters[field] !== undefined) {
      described[field] = filters[field];
    }
  }
  if (typeof filters.predicate === 'function') {
    described.predicate = true;
  }
  return described;
}

/**
 * Replaces the tracked methods on the client itself, as properties of its own over its
 * class's, and reports every call under `<identify> calls`.
 */
export function trackCalls(
  queryClient: TanStackQueryClient,
  queryCache: TanStackQueryCache,
  identify: string,
): CallTracking {
  const client = queryClient as unknown as Record<string, ClientMethod | undefined>;
  const recentCalls: unknown[] = [];
  let methodUnderWay: string | undefined;
  let isTracking = true;
  const stateReport = reportState('tanstackQuery', `${identify} calls`, () => recentCalls);

  function noteCall(method: string, callArguments: unknown[]): void {
    try {
      const filters = readFilters(method, callArguments);
      // Counted before the call runs (a removal would leave nothing to count), and not
      // when counting runs the app's code once more per query: a `predicate`, or a `type`
      // other than `all`, which asks each observer's `enabled`
      const runsAppCode =
        typeof filters.predicate === 'function' ||
        filters.type === 'active' ||
        filters.type === 'inactive';
      const matched = runsAppCode ? undefined : queryCache.findAll(filters).length;
      recentCalls.push({ method, filters: describeFilters(filters), matched });
      recentCalls.splice(0, recentCalls.length - CALLS_SHOWN);
      stateReport.reportChange({ type: method, matched });
    } catch {
      // A call that cannot be described is not noted; it runs as it would
    }
  }

  function wrapMethod(method: string): () => void {
    const original = client[method];
    if (typeof original !== 'function') {
      return () => {};
    }
    const hadOwnMethod = Object.prototype.hasOwnProperty.call(client, method);
    // (A call the library makes inside another, as `invalidateQueries` calls
    // `refetchQueries`, is part of the outer one)
    const wrapper: ClientMethod = function (this: unknown, ...callArguments) {
      if (!isTracking || methodUnderWay !== undefined || !isSessionOn()) {
        return original.apply(this, callArguments);
      }
      noteCall(method, callArguments);
      methodUnderWay = method;
      try {
        return original.apply(this, callArguments);
      } finally {
        methodUnderWay = undefined;
      }
    };
    client[method] = wrapper;
    return () => {
      // (Only if nothing replaced it since: what did is left as it is)
      if (client[method] !== wrapper) {
        return;
      }
      if (hadOwnMethod) {
        client[method] = original;
      } else {
        delete client[method];
      }
    };
  }

  const restores = TRACKED_METHODS.map(wrapMethod);
  return {
    methodUnderWay: () => methodUnderWay,
    stopTracking() {
      isTracking = false;
      restores.forEach((restore) => restore());
      stateReport.stopReporting();
    },
  };
}
