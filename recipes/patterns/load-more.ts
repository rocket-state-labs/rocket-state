/**
 * An endless list: "load more" pages that add up.
 *
 * The gap it fills: an async pod keeps the answer to its latest request, so asking for
 * page 2 replaces page 1, and a quick double click throws a page away. TanStack
 * Query has `useInfiniteQuery` for this.
 *
 * A feed is state of its own shape (the items so far, where to go on from, whether
 * there is more), so it is a plain pod with one function that loads the next page
 * and refuses to run twice at once.
 */
import { pod, type ReadonlyPod } from 'rocket-state';

export interface Page<Item, Cursor> {
  items: Item[];
  /** Where the next page starts, or `undefined` when this was the last one. */
  next: Cursor | undefined;
}

export interface FeedState<Item> {
  items: Item[];
  isLoading: boolean;
  hasMore: boolean;
  error: unknown;
}

export interface Feed<Item> {
  state$: ReadonlyPod<FeedState<Item>>;
  /** Loads the next page and adds it. Does nothing while one is loading or none is left. */
  loadMore(): Promise<void>;
  /** Empties the feed and stops the page that is loading. */
  reset(): void;
}

// #region snippet
export function createFeed<Item, Cursor>(
  loadPage: (cursor: Cursor | undefined, signal: AbortSignal) => Promise<Page<Item, Cursor>>,
  identify?: string,
): Feed<Item> {
  const EMPTY: FeedState<Item> = { items: [], isLoading: false, hasMore: true, error: undefined };
  const state$ = pod(EMPTY, identify === undefined ? undefined : { identify });
  let cursor: Cursor | undefined;
  let controller: AbortController | undefined;

  return {
    state$: state$.readonly(),
    async loadMore() {
      if (state$.isLoading.peek() || !state$.hasMore.peek()) {
        return;
      }
      const request = new AbortController();
      controller = request;
      state$.set((state) => ({ ...state, isLoading: true, error: undefined }));
      try {
        const page = await loadPage(cursor, request.signal);
        if (request.signal.aborted) {
          return;
        }
        cursor = page.next;
        state$.set((state) => ({
          items: [...state.items, ...page.items],
          isLoading: false,
          hasMore: page.next !== undefined,
          error: undefined,
        }));
      } catch (error) {
        if (!request.signal.aborted) {
          state$.set((state) => ({ ...state, isLoading: false, error }));
        }
      }
    },
    reset() {
      controller?.abort();
      cursor = undefined;
      state$.set(EMPTY);
    },
  };
}
// #endregion snippet
