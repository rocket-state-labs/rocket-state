/**
 * Polling and retrying, built on `asyncPod()`.
 *
 * The gap it fills: an async pod makes a request when you ask it to and reports a
 * failure as it comes. RTK Query's `pollingInterval`, TanStack Query's
 * `refetchInterval` and `retry` do the asking again for you.
 *
 * What you get: `withRetry(fetcher, ...)` wraps any fetcher so that a failure is tried
 * again before it reaches `error`, and `poll(request$, ms)` asks again on a timer
 * while you want it to. Both stop cleanly when the request is replaced or cancelled.
 */
import { onCancel, type AsyncPod } from 'rocket-state/async';

export interface RetryOptions {
  /** How many more times to try after the first failure. Default: 3. */
  retries?: number;
  /** How long to wait before try number `attempt` (1 is the first retry), in ms. */
  delay?: (attempt: number) => number;
  /** Return `false` for an error that trying again cannot cure (a 404, say). */
  shouldRetry?: (error: unknown) => boolean;
}

// #region snippet
/** A fetcher that tries again, with a growing pause, before it gives up. */
export function withRetry<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: (...fetcherArguments: [...Args, AbortSignal]) => Promise<Data>,
  options: RetryOptions = {},
): (...fetcherArguments: Args) => Promise<Data> {
  const { retries = 3, delay = (attempt) => 250 * 2 ** (attempt - 1) } = options;
  const { shouldRetry = () => true } = options;
  return async (...fetcherArguments) => {
    const controller = new AbortController();
    // Before the first await: a replaced or cancelled request stops retrying at once
    onCancel(() => controller.abort());
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await fetcher(...fetcherArguments, controller.signal);
      } catch (error) {
        if (attempt >= retries || controller.signal.aborted || !shouldRetry(error)) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, delay(attempt + 1)));
        if (controller.signal.aborted) {
          // Cancelled during the pause: nobody is waiting for another try
          throw error;
        }
      }
    }
  };
}

/**
 * Asks `request$` again every `intervalMs`, counted from when the last answer came
 * (so a slow server is never asked twice at once). Returns the function that stops it.
 */
export function poll<Data, Args extends ReadonlyArray<unknown>>(
  request$: AsyncPod<Data, Args>,
  intervalMs: number,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const askAgain = (): void => {
    timer = setTimeout(() => {
      void request$.refetch().then(() => {
        if (!isStopped) {
          askAgain();
        }
      });
    }, intervalMs);
  };
  askAgain();
  return () => {
    isStopped = true;
    clearTimeout(timer);
  };
}
// #endregion snippet
