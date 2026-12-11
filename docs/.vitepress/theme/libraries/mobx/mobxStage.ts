import { defineLiveStage } from '../../hub/stage/defineLiveStage';

/** MobX's live stage: a store made with `makeAutoObservable`, reported with `reportMobxObservable()`. */
export const MobxLiveStage = defineLiveStage({
  library: 'mobx',
  storeKind: 'a MobX store',
  label: 'Shop',
  workerModule: () => import('./mobxStage.worker.ts?stage'),
});
