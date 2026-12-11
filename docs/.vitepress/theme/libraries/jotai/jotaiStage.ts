import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Jotai's live stage: a Jotai store with `reportJotaiAtoms()`, in a worker of its own. */
export const JotaiLiveStage = defineLiveStage({
  library: 'jotai',
  storeKind: "a Jotai store's atoms",
  label: 'Cart, Total, …',
  workerModule: () => import('./jotaiStage.worker.ts?stage'),
});
