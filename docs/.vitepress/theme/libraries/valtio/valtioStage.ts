import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Valtio's live stage: a `proxy()` state with `reportValtioProxy()`, in a worker of its own. */
export const ValtioLiveStage = defineLiveStage({
  library: 'valtio',
  storeKind: 'a Valtio proxy',
  label: 'Shop',
  workerModule: () => import('./valtioStage.worker.ts?stage'),
});
