import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/**
 * Legend-State's live stage: a Legend-State 3 observable synced with a server, reported with
 * its sync state by `reportLegendObservable()`, in a worker of its own.
 */
export const LegendStateLiveStage = defineLiveStage({
  library: 'legend-state',
  storeKind: 'a Legend-State 3 observable',
  label: 'Todos',
  createWorker: () =>
    new Worker(new URL('./legendStateStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Legend-State live stage',
    }),
});
