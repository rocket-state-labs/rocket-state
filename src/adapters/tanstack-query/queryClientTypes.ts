/**
 * The parts of TanStack Query's objects the adapter reads, typed structurally: nothing of
 * TanStack Query is imported. The `QueryClient` of `@tanstack/query-core` 4 and 5 has
 * them, and so has the one every binding re-exports (`@tanstack/react-query`,
 * `vue-query`, `solid-query`, `svelte-query`, `angular-query`).
 *
 * A query's `isStale()` is read too, by a string in brackets: its name is one the build
 * shortens, and is not declared here.
 */

/** What the cache keeps of one query: `state` is a new object after every change. */
export interface TanStackQueryState {
  data: unknown;
  error: unknown;
  /** `pending` (`loading` in TanStack Query 4), `success` or `error`. */
  status: string;
  /** `fetching`, `paused` or `idle`. */
  fetchStatus: string;
  dataUpdatedAt: number;
  errorUpdatedAt: number;
  fetchFailureCount: number;
  /** From TanStack Query 4.13.0. */
  fetchFailureReason?: unknown;
  isInvalidated: boolean;
  /** `{ fetchMore: { direction } }` while an infinite query fetches a page. */
  fetchMeta?: unknown;
}

/** One query of the cache (`Query`). */
export interface TanStackQuery {
  queryKey: readonly unknown[];
  /** The library's own stable string of the key: `["todos",1]`. */
  queryHash: string;
  state: TanStackQueryState;
  meta?: unknown;
  getObserversCount(): number;
}

/** What a query's `updated` event says changed it (the library's own action). */
export interface TanStackQueryAction {
  type: string;
  manual?: boolean | undefined;
  error?: unknown;
  state?: unknown;
}

/** An event of the query cache, as `queryCache.subscribe()` hands it to its listener. */
export interface TanStackQueryCacheEvent {
  type: string;
  query: TanStackQuery;
  action?: TanStackQueryAction | undefined;
}

export interface TanStackQueryCache {
  subscribe(listener: (event: TanStackQueryCacheEvent) => void): () => void;
  getAll(): TanStackQuery[];
  get(queryHash: string): TanStackQuery | undefined;
  /** Given a filters object (`{ queryKey, exact, type, stale }`), as both versions take one. */
  findAll(filters?: object): TanStackQuery[];
}

/** What the cache keeps of one mutation. */
export interface TanStackMutationState {
  /** `idle`, `pending` (`loading` in TanStack Query 4), `success` or `error`. */
  status: string;
  isPaused: boolean;
  failureCount: number;
  /** From TanStack Query 4.13.0. */
  failureReason?: unknown;
  error: unknown;
  /** From TanStack Query 5. */
  submittedAt?: number;
  variables: unknown;
  data: unknown;
}

/** One mutation of the cache (`Mutation`). */
export interface TanStackMutation {
  mutationId: number;
  options: { mutationKey?: unknown; scope?: unknown };
  state: TanStackMutationState;
}

/** An event of the mutation cache, as `mutationCache.subscribe()` hands it to its listener. */
export interface TanStackMutationCacheEvent {
  type: string;
  mutation?: TanStackMutation | undefined;
  action?: { type: string } | undefined;
}

export interface TanStackMutationCache {
  subscribe(listener: (event: TanStackMutationCacheEvent) => void): () => void;
  getAll(): TanStackMutation[];
}

/** The part of a `QueryClient` the adapter uses. */
export interface TanStackQueryClient {
  getQueryCache(): TanStackQueryCache;
  getMutationCache(): TanStackMutationCache;
}

export interface ReportQueryClientOptions {
  /**
   * The first word of every label the client is reported under: `Queries` gives
   * `Queries ["todos",1]`, `Queries mutations` and `Queries calls`. Two clients reported at
   * once need two.
   */
  identify: string;
  /**
   * Whether a query is reported (every query when not given). Asked once per query, as a
   * session first sees it; a query it refuses, or for which it throws, is not reported.
   */
  shouldReportQuery?: ((query: TanStackQuery) => boolean) | undefined;
  /**
   * Whether a mutation is reported (every mutation when not given). Asked once per
   * mutation; a mutation it refuses, or for which it throws, is not reported.
   */
  shouldReportMutation?: ((mutation: TanStackMutation) => boolean) | undefined;
  /**
   * What of a query's or a mutation's data is reported, in place of the data itself: a
   * summary, a part, or `undefined` to leave the data out. Called at each report of a
   * query or of the mutations that has data, while a session is on; when it throws, that
   * report leaves the data out.
   */
  serializeData?: ((data: unknown, owner: TanStackQuery | TanStackMutation) => unknown) | undefined;
  /**
   * `true` to see the calls of the client that change queries (`invalidateQueries`,
   * `refetchQueries`, `resetQueries`, `removeQueries`, `cancelQueries`, `setQueryData` and
   * `setQueriesData`), each with how many queries it matched: see `reportQueryClient`.
   */
  trackCalls?: boolean | undefined;
}
