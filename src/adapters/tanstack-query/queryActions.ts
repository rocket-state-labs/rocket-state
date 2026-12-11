import type { TanStackQuery, TanStackQueryAction } from './queryClientTypes';
import { describeError, isCancellation } from './queryValue';

/** The action and the origin a query's report is made with. */
export interface DescribedUpdate {
  action: { type: string; [detail: string]: unknown };
  /** `setQueryData` for a write of the app's; otherwise unknown here. */
  origin: string | undefined;
}

const CANCELLED: DescribedUpdate = { action: { type: 'cancelled' }, origin: undefined };

/**
 * `true` for the `setState` with which TanStack Query 5.85.2 and later put a query back as
 * it was before a fetch that was cancelled: the state written ends a fetch the query was
 * last reported to be making. (Before 5.85.2 the cancellation is an `error` action that
 * carries the `CancelledError`.)
 */
function endsFetch(action: TanStackQueryAction, fetchStatusBefore: string | undefined): boolean {
  const stateWritten = action.state as { fetchStatus?: unknown } | undefined;
  return (
    stateWritten?.fetchStatus === 'idle' &&
    (fetchStatusBefore === 'fetching' || fetchStatusBefore === 'paused')
  );
}

/**
 * The action of a query's `updated` event, as an agent reads it: the library's own type,
 * with the error's message where there is one. `fetchStatusBefore` is the query's fetch
 * status as it was last reported.
 *
 * The cache never says why a fetch started (a mount, a window focus, an interval, an
 * invalidation and a reconnect look alike), so no origin is guessed for it: only a write
 * the app made with `setQueryData` (the action says `manual`) has one.
 */
export function describeQueryUpdate(
  action: TanStackQueryAction,
  query: TanStackQuery,
  fetchStatusBefore: string | undefined,
): DescribedUpdate {
  switch (action.type) {
    case 'success':
      return {
        action: { type: 'success' },
        origin: action.manual === true ? 'setQueryData' : undefined,
      };
    case 'error':
      return isCancellation(action.error)
        ? CANCELLED
        : { action: { type: 'error', message: describeError(action.error) }, origin: undefined };
    case 'failed':
      // (The count is read from the state, which every release keeps; before TanStack
      // Query 4.13.0 the action carries neither it nor the error)
      return {
        action: {
          type: 'failed',
          failureCount: query.state.fetchFailureCount,
          message: describeError(action.error),
        },
        origin: undefined,
      };
    case 'setState':
      return endsFetch(action, fetchStatusBefore)
        ? CANCELLED
        : { action: { type: 'setState' }, origin: undefined };
    default:
      // `fetch`, `invalidate`, `pause` and `continue`, which carry nothing to show
      return { action: { type: action.type }, origin: undefined };
  }
}
