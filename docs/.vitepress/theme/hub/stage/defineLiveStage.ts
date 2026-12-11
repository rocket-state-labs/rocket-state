import { defineComponent, h } from 'vue';
import HubLiveStage from '../HubLiveStage.vue';

/** What a library hands the stage: everything but the page's own place for it. */
export interface LiveStageSetup {
  /** The id in `LIBRARIES`. */
  library: string;
  /** What runs on the stage, in a few words: `a Redux Toolkit store`. */
  storeKind: string;
  /** The label its store is reported under. */
  label: string;
  /**
   * Starts its worker. Written in the library's own folder as
   * `new Worker(new URL('./<id>Stage.worker.ts', import.meta.url), { type: 'module' })`:
   * the bundler finds a worker only where its address is written out like that.
   */
  createWorker: () => Worker;
}

/**
 * A library's live stage, as a component a page names (`<ReduxLiveStage />`): registered
 * in `hub/register.ts`. The worker module is loaded only when a stage starts.
 */
export function defineLiveStage(setup: LiveStageSetup) {
  return defineComponent({
    name: 'LiveStageOfLibrary',
    setup: () => () => h(HubLiveStage, { ...setup }),
  });
}
