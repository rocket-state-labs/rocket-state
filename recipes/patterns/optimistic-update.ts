/**
 * Show a change at once, and take it back if the server says no.
 *
 * The gap it fills: an async pod's `data` is what the server last answered, and it is
 * read-only. RTK Query (`updateQueryData`) and TanStack Query (`setQueryData`) let
 * you write the cached answer ahead of the server and roll it back.
 *
 * Here the optimistic value lies over the server's: `data$` shows the overlay while
 * a change is on its way, and the server's answer otherwise. Nothing is rolled back
 * by hand: when the request fails, the overlay goes and the true data shows again.
 */
import { pod, type ComputedPod } from 'rocket-state';
import type { AsyncPod } from 'rocket-state/async';

export interface Optimistic<Data> {
  /** What to show: the optimistic value while a change is under way, else the server's. */
  data$: ComputedPod<Data | undefined>;
  /** `true` while a change is on its way to the server. */
  isSaving$: ComputedPod<boolean>;
  /**
   * Shows `change(current)` at once, calls `send`, then loads the truth again.
   * Resolves when that is done; rejects with what `send` rejected with.
   */
  mutate(change: (current: Data | undefined) => Data, send: () => Promise<unknown>): Promise<void>;
}

// #region snippet
export function optimistic<Data, Args extends ReadonlyArray<unknown>>(
  request$: AsyncPod<Data, Args>,
): Optimistic<Data> {
  const overlay$ = pod<{ value: Data } | undefined>(undefined, { restorable: false });
  const data$ = pod(() => {
    const overlay = overlay$.get();
    return overlay === undefined ? request$.data.get() : overlay.value;
  });
  return {
    data$,
    isSaving$: pod(() => overlay$.get() !== undefined),
    async mutate(change, send) {
      overlay$.set({ value: change(data$.peek()) });
      try {
        await send();
        // The server has the change: fetch what it now holds before the overlay goes
        await request$.refetch();
      } finally {
        overlay$.set(undefined);
      }
    },
  };
}
// #endregion snippet
