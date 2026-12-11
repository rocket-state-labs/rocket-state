/**
 * The live stage of Jotai's pages: a Jotai store whose atoms the real `reportJotaiAtoms()`
 * reports, and a session of its own (`runStage`). A Jotai store needs no page: it runs here,
 * in the stage's worker. The app is `jotaiStageApp.ts`.
 */
import { runStage } from '../../hub/stage/runStage';
import { createJotaiStageApp } from './jotaiStageApp';

runStage({ sessionName: 'Orbit Supply', createApp: createJotaiStageApp });
