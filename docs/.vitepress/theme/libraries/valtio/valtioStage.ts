import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Valtio's live stage: a `proxy()` state with `reportValtioProxy()`, in a worker of its own. */
export const ValtioLiveStage = defineLiveStage({
  library: 'valtio',
  storeKind: 'a Valtio proxy',
  label: 'Shop',
  createWorker: () =>
    new Worker(new URL('./valtioStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Valtio live stage',
    }),
});
