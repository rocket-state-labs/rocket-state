import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/**
 * TanStack Query's live stage: a `QueryClient` with `reportQueryClient()`, in a worker of its
 * own, whose server answers inside the worker.
 */
export const TanStackQueryLiveStage = defineLiveStage({
  library: 'tanstack-query',
  storeKind: 'a TanStack Query client',
  label: 'Queries',
  workerModule: () => import('./tanstackQueryStage.worker.ts?stage'),
});
