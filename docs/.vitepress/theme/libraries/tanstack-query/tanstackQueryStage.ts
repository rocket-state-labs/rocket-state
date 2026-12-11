import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/**
 * TanStack Query's live stage: a `QueryClient` with `reportQueryClient()`, in a worker of its
 * own, whose server answers inside the worker.
 */
export const TanStackQueryLiveStage = defineLiveStage({
  library: 'tanstack-query',
  storeKind: 'a TanStack Query client',
  label: 'Queries',
  createWorker: () =>
    new Worker(new URL('./tanstackQueryStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'TanStack Query live stage',
    }),
});
