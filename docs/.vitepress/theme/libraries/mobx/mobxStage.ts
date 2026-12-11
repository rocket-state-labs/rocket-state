import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** MobX's live stage: a store made with `makeAutoObservable`, reported with `reportMobxObservable()`. */
export const MobxLiveStage = defineLiveStage({
  library: 'mobx',
  storeKind: 'a MobX store',
  label: 'Shop',
  createWorker: () =>
    new Worker(new URL('./mobxStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'MobX live stage',
    }),
});
