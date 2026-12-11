/**
 * What differs between the libraries in the hero's two stories, one entry per library in
 * `LIBRARIES`' order. The stories themselves are written once (`scenarios.ts`); an entry
 * gives them what is true of its library: the capture of a real run (its fixture, which every
 * row of a tool's result and every line of the developer panel is read from), the line of
 * code the agent changes, and the sentences it concludes with.
 *
 * `tests/docs.heroScenes.test.ts` holds each entry to its fixture and to the shop that was
 * captured (`docs/scripts/hero-scenes/<id>.capture.tsx`): a row the fixture does not hold, a
 * name the agent quotes that neither holds, or a line of code the shop does not have, fails.
 */
import { LIBRARIES } from '../../libraries/libraries';
import type { FixtureEvent, SceneFixture } from './fixtureRows';
import { jotaiScene } from './libraries/jotai';
import { legendStateScene } from './libraries/legendState';
import { mobxScene } from './libraries/mobx';
import { reactScene } from './libraries/react';
import { recoilScene } from './libraries/recoil';
import { reduxScene } from './libraries/redux';
import { rocketScene } from './libraries/rocket';
import { tanstackQueryScene } from './libraries/tanstackQuery';
import { valtioScene } from './libraries/valtio';
import { xstateScene } from './libraries/xstate';
import { zustandScene } from './libraries/zustand';

/** A sentence of the agent's: plain words, with the names it quotes set apart as code. */
export type RichText = Array<string | { code: string }>;

/** Lines the agent took out of a file and put in. Each is in the captured shop as it is. */
export interface CodeEdit {
  file: string;
  removed: string[];
  added: string[];
}

export interface LibraryScene {
  /** The library's id in `LIBRARIES`. */
  id: string;
  fixture: SceneFixture;
  /** The library sends to the Redux DevTools extension itself: the panel is that extension. */
  usesReduxDevTools: boolean;
  /** Which events of a result are shown, where the library reports many, and which paths first. */
  shows?: {
    event?: (event: FixtureEvent) => boolean;
    path?: (path: string) => boolean;
  };
  triage: {
    diagnosis: RichText;
    /** The diagnosis rests on what only the engine reports. */
    isDiagnosisFromEngine?: boolean;
    badgeEdit: CodeEdit;
    fix: RichText;
  };
  feature: {
    storeEdit: CodeEdit;
    verdict: RichText;
    isVerdictFromEngine?: boolean;
  };
}

const SCENES: Record<string, LibraryScene> = Object.fromEntries(
  [
    rocketScene,
    reduxScene,
    zustandScene,
    mobxScene,
    valtioScene,
    jotaiScene,
    recoilScene,
    legendStateScene,
    xstateScene,
    tanstackQueryScene,
    reactScene,
  ].map((scene) => [scene.id, scene]),
);

/** Every library's scenes, in the order of `LIBRARIES`. A library with none is a mistake: it throws. */
export const LIBRARY_SCENES: readonly LibraryScene[] = LIBRARIES.map((library) => {
  const scene = SCENES[library.id];
  if (scene === undefined) {
    throw new Error(`The hero has no scenes for "${library.id}"`);
  }
  return scene;
});

/** The scenes of one library, by its id in `LIBRARIES`. */
export function libraryScene(id: string): LibraryScene {
  const scene = SCENES[id];
  if (scene === undefined) {
    throw new Error(`The hero has no scenes for "${id}"`);
  }
  return scene;
}
