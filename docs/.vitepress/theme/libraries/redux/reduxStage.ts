import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** Redux's live stage: a Redux Toolkit store with `reduxReporter()`, in a worker of its own. */
export const ReduxLiveStage = defineLiveStage({
  library: 'redux',
  storeKind: 'a Redux Toolkit store',
  label: 'Shop',
  createWorker: () =>
    new Worker(new URL('./reduxStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Redux live stage',
    }),
});
