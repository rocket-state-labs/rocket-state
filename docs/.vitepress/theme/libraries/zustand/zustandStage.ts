import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Zustand's live stage: a store with `devtools`, `persist` and `zustandReporter()`, in a worker of its own. */
export const ZustandLiveStage = defineLiveStage({
  library: 'zustand',
  storeKind: 'a Zustand store with persist',
  label: 'Shop',
  createWorker: () =>
    new Worker(new URL('./zustandStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Zustand live stage',
    }),
});
