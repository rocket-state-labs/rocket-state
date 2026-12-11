import type { ReportQueryClientOptions, TanStackMutation, TanStackQuery } from './queryClientTypes';

/**
 * What one query is reported as: plain data the adapter builds, never the `Query` object,
 * its options or its raw `fetchMeta` (which can hold the devtools' copy of the options).
 */

/** TanStack Query 4 calls "no data yet" `loading`, 5 `pending`: an agent reads one word. */
export function normaliseStatus(status: string): string {
  return status === 'loading' ? 'pending' : status;
}

/**
 * The `CancelledError` a cancelled fetch is rejected with: its constructor sets `revert`
 * and `silent` on it in every release (an `Error` from 5.52.0 on, a class of its own
 * before, with no message).
 */
export function isCancellation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'revert' in error && 'silent' in error;
}

/**
 * An error as `"<name>: <message>"` when it has a message, so that what it carries beside
 * is not sent (an `AxiosError` holds the request, with its `Authorization` header);
 * anything else as it is. A cancellation is `CancelledError` in every release.
 */
export function describeError(error: unknown): unknown {
  if (isCancellation(error)) {
    return 'CancelledError';
  }
  const message = (error as { message?: unknown } | null | undefined)?.message;
  if (typeof message !== 'string') {
    return error;
  }
  const name = (error as { name?: unknown }).name;
  return `${typeof name === 'string' && name !== '' ? name : 'Error'}: ${message}`;
}

/**
 * `true` when the query's data is stale: `query.isStale()`, which reads the observers'
 * last results (read by its name in brackets: the build shortens that name elsewhere).
 */
export function readStaleness(query: TanStackQuery): boolean {
  return (query as unknown as Record<string, () => boolean>)['isStale']() === true;
}

/**
 * The word TanStack Query's own devtools show for a query, by their rule and in its order:
 * a query with no observer is `inactive` unless it is fetching.
 */
function describeQueryState(fetchStatus: string, observers: number, isStale: boolean): string {
  if (fetchStatus === 'fetching') {
    return 'fetching';
  }
  if (observers === 0) {
    return 'inactive';
  }
  if (fetchStatus === 'paused') {
    return 'paused';
  }
  return isStale ? 'stale' : 'fresh';
}

/**
 * Data as `serializeData` says to report it: as it is without the option, left out
 * (`undefined`) when the option returns nothing or throws.
 */
export function serializeData(
  data: unknown,
  owner: TanStackQuery | TanStackMutation,
  options: ReportQueryClientOptions,
): unknown {
  if (data === undefined || options.serializeData === undefined) {
    return data;
  }
  try {
    return options.serializeData(data, owner);
  } catch {
    // The app said the raw data is not to be shown: it is left out of this report
    return undefined;
  }
}

/** The direction of the page an infinite query is fetching, while it fetches one. */
function readFetchMore(fetchMeta: unknown): unknown {
  const fetchMore = (fetchMeta as { fetchMore?: { direction?: unknown } } | null | undefined)
    ?.fetchMore;
  return fetchMore?.direction;
}

/** What a query is reported as, its observer count and staleness read by the caller. */
export function buildQueryValue(
  query: TanStackQuery,
  observers: number,
  isStale: boolean,
  options: ReportQueryClientOptions,
): Record<string, unknown> {
  const state = query.state;
  const value: Record<string, unknown> = {
    queryKey: query.queryKey,
    state: describeQueryState(state.fetchStatus, observers, isStale),
    status: normaliseStatus(state.status),
    fetchStatus: state.fetchStatus,
  };
  if (state.fetchStatus !== 'idle') {
    value.fetchMore = readFetchMore(state.fetchMeta);
  }
  // (Written with its name in brackets, as it is read)
  value['isStale'] = isStale;
  value.isInvalidated = state.isInvalidated;
  value.observers = observers;
  value.data = serializeData(state.data, query, options);
  value.dataUpdatedAt = state.dataUpdatedAt;
  value.error = describeError(state.error);
  value.errorUpdatedAt = state.errorUpdatedAt;
  value.fetchFailureCount = state.fetchFailureCount;
  // (Left out by TanStack Query 4.0 to 4.12, which keep no reason)
  value.fetchFailureReason = describeError(state.fetchFailureReason);
  if (query.meta !== undefined) {
    value.meta = query.meta;
  }
  return value;
}
