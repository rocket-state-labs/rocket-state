import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Jotai's live stage: a Jotai store with `reportJotaiAtoms()`, in a worker of its own. */
export const JotaiLiveStage = defineLiveStage({
  library: 'jotai',
  storeKind: 'a Jotai store, one label per atom',
  label: 'Cart, Total, …',
  createWorker: () =>
    new Worker(new URL('./jotaiStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Jotai live stage',
    }),
});
