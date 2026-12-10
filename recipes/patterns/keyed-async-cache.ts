/**
 * A cache of requests by key, built on `asyncPod()`.
 *
 * The gap it fills: one async pod holds one request. It does not keep a result per
 * argument, and two components that ask for the same thing make two requests. RTK
 * Query, TanStack Query, Jotai's `atomFamily` and Recoil's `selectorFamily` do that
 * for you; here it is forty lines you own.
 *
 * What you get: one async pod per key, made on first use and shared by everyone who
 * asks for that key (so requests are deduplicated), a time a result stays fresh, and
 * invalidation by key or by a test on the key.
 *
 * What it leaves out, on purpose: garbage collection of keys nobody uses (call
 * `remove`), retries and polling (see `polling-and-retry.ts`), and normalised entities.
 */
import { asyncPod, onCancel, type AsyncPod } from 'rocket-state/async';

export interface AsyncCacheOptions<Key, Data> {
  /** Loads the data for one key. Abort the request when `signal` says so. */
  fetcher: (key: Key, signal: AbortSignal) => Promise<Data>;
  /** How long a result is served without asking again, in milliseconds. Default: 0. */
  freshFor?: number;
  /** Turns a key into the string it is cached under. Default: `JSON.stringify`. */
  keyOf?: (key: Key) => string;
  /** Labels each entry for DevTools and the MCP server: `<identify>(<key>)`. */
  identify?: string;
}

interface CacheEntry<Key, Data> {
  key: Key;
  request$: AsyncPod<Data, []>;
  /** When the latest successful result arrived, or 0 before there was one. */
  loadedAt: number;
}

export interface AsyncCache<Key, Data> {
  /**
   * The async pod for `key`. Asks the server when there is no result yet or the
   * result is no longer fresh; a request already under way is not started twice.
   */
  get(key: Key): AsyncPod<Data, []>;
  /** The async pod for `key` if it was ever asked for. Never starts a request. */
  peek(key: Key): AsyncPod<Data, []> | undefined;
  /** Asks again for every cached key (or those `matches` accepts): after a mutation, say. */
  invalidate(matches?: (key: Key) => boolean): void;
  /** Forgets a key: its request is cancelled and its pod is no longer handed out. */
  remove(key: Key): void;
}

// #region snippet
export function createAsyncCache<Key, Data>(
  options: AsyncCacheOptions<Key, Data>,
): AsyncCache<Key, Data> {
  const { fetcher, freshFor = 0, keyOf = JSON.stringify, identify } = options;
  const entries = new Map<string, CacheEntry<Key, Data>>();

  function load(entry: CacheEntry<Key, Data>): void {
    void entry.request$.refetch().then(() => {
      if (entry.request$.error.peek() === undefined) {
        entry.loadedAt = Date.now();
      }
    });
  }

  function createEntry(key: Key): CacheEntry<Key, Data> {
    const request$ = asyncPod(
      () => {
        const controller = new AbortController();
        // Told when this request is replaced, cancelled or reset: stop the real one
        onCancel(() => controller.abort());
        return fetcher(key, controller.signal);
      },
      { identify: identify === undefined ? undefined : `${identify}(${keyOf(key)})` },
    );
    return { key, request$, loadedAt: 0 };
  }

  return {
    get(key) {
      const cacheKey = keyOf(key);
      let entry = entries.get(cacheKey);
      if (entry === undefined) {
        entry = createEntry(key);
        entries.set(cacheKey, entry);
      }
      const isFresh = entry.loadedAt > 0 && Date.now() - entry.loadedAt < freshFor;
      if (!isFresh && !entry.request$.isLoading.peek()) {
        load(entry);
      }
      return entry.request$;
    },
    peek: (key) => entries.get(keyOf(key))?.request$,
    invalidate(matches = () => true) {
      for (const entry of entries.values()) {
        if (matches(entry.key)) {
          load(entry);
        }
      }
    },
    remove(key) {
      const cacheKey = keyOf(key);
      entries.get(cacheKey)?.request$.cancel();
      entries.delete(cacheKey);
    },
  };
}
// #endregion snippet
