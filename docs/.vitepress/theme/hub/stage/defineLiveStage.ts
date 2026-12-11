import { defineComponent, h } from 'vue';
import HubLiveStage from '../HubLiveStage.vue';

/** What a library hands the stage: everything but the page's own place for it. */
export interface LiveStageSetup {
  /** The id in `LIBRARIES`. */
  library: string;
  /** What runs on the stage, in a few words: `a Redux Toolkit store`. */
  storeKind: string;
  /** The label its store is reported under. */
  label?: string;
  /** For a stage that reports under several labels (an atom each): all of them, for its header. */
  labels?: readonly string[];
  /**
   * Starts its worker. Written in the library's own folder as
   * `new Worker(new URL('./<id>Stage.worker.ts', import.meta.url), { type: 'module' })`:
   * the bundler finds a worker only where its address is written out like that. The site's
   * build then makes it as an app ships it (minified, with each library's production build);
   * `workerModule` makes it as a developer runs it, and is the one to use.
   */
  createWorker?: () => Worker;
  /**
   * Loads the address of its worker's script, bundled as a developer runs it, the same on the
   * dev server and in the build (`NODE_ENV` development, nothing minified, every name kept:
   * `stageFrames.ts`). Written in the library's own folder, in place of `createWorker`:
   * `workerModule: () => import('./<id>Stage.worker.ts?stage'),`
   */
  workerModule?: () => Promise<{ default: string }>;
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

/** What a library hands a stage that runs in a frame: as for a worker, with its frame's module. */
export interface FrameStageSetup extends Omit<LiveStageSetup, 'createWorker'> {
  /**
   * The address of its frame's script, written in the library's own folder as
   * `import frameModule from './<id>Stage.frame.tsx?frame'` (`?frame&react=18` for a library
   * that runs on React 18): the site bundles the module, with everything it imports and React's
   * development build, into one script of its own (`stageFrames.ts`), the same on the dev
   * server and in the build. (`?worker&url` loads too, as the site's build makes a worker:
   * minified, and with React's production build.)
   */
  frameModule: string;
}

/**
 * A library's live stage run in a frame of the page (`runFrameStage()`), for a library that
 * needs a page to run in: React's own hooks, Recoil. The same component as `defineLiveStage()`
 * makes, and registered the same way.
 */
export function defineFrameStage(setup: FrameStageSetup) {
  return defineComponent({
    name: 'FrameStageOfLibrary',
    setup: () => () => h(HubLiveStage, { ...setup }),
  });
}
