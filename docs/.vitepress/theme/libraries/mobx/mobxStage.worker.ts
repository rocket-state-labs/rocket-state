/**
 * The live stage of MobX's pages, in a worker of its own: the app (`mobxStageApp.ts`) and a
 * session of its own (`runStage`).
 */
import { runStage } from '../../hub/stage/runStage';
import { createMobxStageApp } from './mobxStageApp';

// MobX prints what a reaction throws (the mystery crate's) to the console. On the stage the
// session shows it, as the event `error/mobx reaction`, and the visitor's console stays quiet
const printError = console.error.bind(console);
console.error = (...parts: unknown[]) => {
  if (typeof parts[0] === 'string' && parts[0].startsWith('[mobx]')) {
    return;
  }
  printError(...parts);
};

runStage({ sessionName: 'Orbit Supply', createApp: createMobxStageApp });
