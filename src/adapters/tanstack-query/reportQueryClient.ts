import { reportMutations } from './mutationReports';
import type { ReportQueryClientOptions, TanStackQueryClient } from './queryClientTypes';
import { createQueryReports } from './queryReports';
import { trackCalls } from './trackedCalls';

/**
 * Reports the queries and mutations of a TanStack Query `QueryClient` (4.0.0 and later)
 * to the MCP session that is on, and every change of them with what the library says
 * caused it. Returns the function that ends it.
 *
 * ```ts
 * // A client made once, at module level (in development only)
 * export const queryClient = new QueryClient();
 * if (process.env.NODE_ENV !== 'production') {
 *   reportQueryClient(queryClient, { identify: 'Queries' });
 * }
 *
 * // A client made in a component, `useState(() => new QueryClient())`, which React may
 * // make twice and throw one away: report it from a component under the provider, with
 * // the library's own hook, never in the initializer
 * function ReportQueries() {
 *   const client = useQueryClient();
 *   useEffect(() => reportQueryClient(client, { identify: 'Queries' }), [client]);
 *   return null;
 * }
 *
 * // Next.js, `getQueryClient()`: on the browser's branch only, never for a client made
 * // per request on the server (each would take the labels over and stay subscribed)
 * if (isServer) return makeQueryClient();
 * if (!browserQueryClient) {
 *   browserQueryClient = makeQueryClient();
 *   reportQueryClient(browserQueryClient, { identify: 'Queries' });
 * }
 * ```
 *
 * A test that makes a client of its own needs nothing: with no session on, nothing is
 * read; or it calls the function returned.
 *
 * **What an agent sees.** One label per query, `<identify> <queryHash>` (the hash is the
 * library's own string of the key: `Queries ["todos",1]`), made as a session first sees
 * the query and ended as the cache removes it (`removeQueries`, garbage collection,
 * `clear()`). Its value is plain data: `queryKey`; `state`, the word TanStack Query's
 * devtools show, by their rule (`fetching` when fetching, `inactive` with no observer,
 * `paused`, `stale`, `fresh`); `status` (TanStack Query 4's `loading` is `pending`);
 * `fetchStatus`; `fetchMore`, the direction of the page an infinite query is fetching;
 * `isStale`; `isInvalidated`; `observers`, how many there are; `data`; `dataUpdatedAt`;
 * `error`; `errorUpdatedAt`; `fetchFailureCount`; `fetchFailureReason` (from 4.13.0); and
 * `meta` when the query has one. An error with a message is `"<name>: <message>"`, so that
 * what it holds beside (an `AxiosError` holds the request and its headers) is not sent;
 * anything else thrown is sent as it is.
 *
 * Each report has an action, from the cache's event: `added` (the first report of a query
 * the cache makes while a session is on; one it held before is first reported with no
 * action); `fetch`; `success`; `error` with its `message`; `failed` with `failureCount`
 * and (from 4.13.0) `message`, a try that failed and will be retried; `invalidate`;
 * `pause`; `continue`;
 * `setState` (a hydration of a query that existed, a reset); `cancelled`, a fetch that
 * was cancelled (before 5.85.2 the library dispatches an `error` that carries a
 * `CancelledError`; from 5.85.2 it puts the query back with a `setState`, and a
 * `setState` that ends a fetch the query was last reported making is read as one); `observers`,
 * when the number of observers changed; `stale`, when only the staleness turned (with
 * time, while the query has observers). A `success` the app wrote (`setQueryData`, an
 * optimistic update, its rollback) has the origin `setQueryData`. Nothing else has an
 * origin: the cache does not say why a fetch started (a mount, a window focus, an
 * interval, an invalidation and a reconnect look alike). It is read from the order of
 * events: an `invalidate` followed by a `fetch` of the same query is an invalidation, and
 * a mutation's `success` comes after the refetch its `onSuccess` waited for.
 *
 * The events that change nothing shown are not reported: an observer's options set at
 * every render, results worked out again to the same state. A state already reported (a
 * write another listener made inside the library's dispatch) is not reported twice.
 *
 * One label, `<identify> mutations`, holds the latest twenty mutations, newest last, by
 * `mutationId`: `mutationKey`, `status`, `isPaused`, `failureCount`, `failureReason` (from
 * 4.13.0), `error`, `submittedAt` (from 5), `variables`, `data` and `scope`. Its action
 * names the mutation: `{ type, mutationId, mutationKey }`, `type` being `added`, `pending`
 * (TanStack Query 4's `loading`), `success`, `error`, `failed`, `pause`, `continue` or
 * `removed`. The `context` that
 * `onMutate` returned is not shown. `variables` are what the app passed to `mutate`, and
 * may be a password: leave such a mutation out with `shouldReportMutation`.
 *
 * **What it costs.** It subscribes to the two caches as it is called, which changes
 * nothing the library does, and while no session is on its listeners only ask whether
 * one is on. It subscribes to nothing else (not the focus or online managers, which
 * would add listeners to the window). While a session is on, every report reads the
 * query and sends its data again: trim large data, an infinite query's `pages` above
 * all, with `serializeData`:
 *
 * ```ts
 * reportQueryClient(queryClient, {
 *   identify: 'Queries',
 *   serializeData: (data) =>
 *     isInfinite(data)
 *       ? { pageCount: data.pages.length, lastPage: data.pages[data.pages.length - 1] }
 *       : data,
 *   shouldReportMutation: (mutation) => mutation.options.mutationKey?.[0] !== 'login',
 * });
 * ```
 *
 * `serializeData`, `shouldReportQuery` and `shouldReportMutation` are called only while a
 * session is on; each predicate once per query or mutation. A predicate that throws
 * leaves its query or mutation out; a `serializeData` that throws leaves the data out of
 * that report. `query.isStale()` is called while a session is on, inside a `try`: it reads
 * the observers' last results. Nothing is ever thrown into the library, whose listeners
 * run inside its dispatch, at times inside a render.
 *
 * **`trackCalls: true`** is the one option that changes something of the app's: while the
 * report lasts, it replaces seven methods of this client, as properties of the instance
 * over its class's (`invalidateQueries`, `refetchQueries`, `resetQueries`,
 * `removeQueries`, `cancelQueries`, `setQueryData`, `setQueriesData`). Each call is passed
 * on as it was made, its result and its errors untouched; while a session is on it is
 * reported under `<identify> calls`, the last twenty `{ method, filters, matched }` (the
 * plain filters: `queryKey`, `exact`, `type`, `refetchType`, `stale`, and `predicate:
 * true`, a key given first, as TanStack Query 4 takes it, read as `queryKey`; `matched`, how many queries the filters matched before the call ran, left out
 * when counting would run the app's `predicate` or `enabled`), with the action `{ type:
 * <method>, matched }`: an `invalidateQueries` that matched no query, of which the cache
 * says nothing, is one event. Every query report made while the call runs has the method
 * as its origin (a `setQueryData` stays `setQueryData`); what the call starts and
 * finishes later (a refetch's `success`) has none. A call the library makes inside another
 * (`invalidateQueries` refetches through `refetchQueries`) is part of the outer one. The
 * function returned puts each method back, unless something replaced it since.
 *
 * Each label is one live report, whichever library reports it: two clients reported at
 * once need two `identify` (with one, a warning in development names each label they
 * share).
 */
export function reportQueryClient(
  queryClient: TanStackQueryClient,
  options: ReportQueryClientOptions,
): () => void {
  const queryCache = queryClient.getQueryCache();
  const mutationCache = queryClient.getMutationCache();
  const calls =
    options.trackCalls === true ? trackCalls(queryClient, queryCache, options.identify) : undefined;
  const queries = createQueryReports(queryCache, options, () => calls?.methodUnderWay());
  // As a session starts, the mutations' label is told, as every label is: reading it
  // connects the queries the cache made while no session was on
  const mutations = reportMutations(mutationCache, options, queries.connectMissedQueries);
  const stopHearingQueries = queryCache.subscribe(queries.hearQueryEvent);
  const stopHearingMutations = mutationCache.subscribe(mutations.hearMutationEvent);
  return () => {
    stopHearingQueries();
    stopHearingMutations();
    queries.stopReporting();
    mutations.stopReporting();
    calls?.stopTracking();
  };
}
