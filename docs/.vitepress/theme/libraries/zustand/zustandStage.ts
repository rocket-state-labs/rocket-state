import { defineComponent, h } from 'vue';
import type { LiveStageSetup } from '../../hub/stage/defineLiveStage';
import ZustandLiveStageView from './ZustandLiveStageView.vue';

const setup: LiveStageSetup = {
  library: 'zustand',
  storeKind: 'a Zustand store with persist',
  label: 'Shop',
  createWorker: () =>
    new Worker(new URL('./zustandStage.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Zustand live stage',
    }),
};

/**
 * Zustand's live stage: a store with `devtools`, `persist` and `zustandReporter()`, in a worker
 * of its own. Made as `defineLiveStage()` makes a stage, with the view that also draws `origin`
 * (`ZustandLiveStageView.vue` says why).
 */
export const ZustandLiveStage = defineComponent({
  name: 'ZustandLiveStage',
  setup: () => () => h(ZustandLiveStageView, { ...setup }),
});
