/**
 * Which releases of each library are supported: the one place to change them.
 *
 * - `minimum`: the oldest release that is tested. Older ones are never selected.
 * - `excluded`: releases that are never tested, each with the reason (a broken publish, a
 *   release the library itself withdrew). A release that fails and is not to be supported goes
 *   here; until it does, the daily check tests it again every day.
 * - `pinned`: the releases run on every pull request. `ci.yml` lists the same versions in its
 *   `react` and `adapters` matrices, and `tests/compatibility.workflows.test.ts` fails when the
 *   two differ.
 *
 * Every version is written exactly as npm publishes it.
 */
import type { LineId } from './lines.ts';

export interface SupportedVersions {
  minimum: string;
  excluded: Readonly<Record<string, string>>;
  pinned: readonly string[];
}

export const SUPPORTED_VERSIONS: Readonly<Record<LineId, SupportedVersions>> = {
  react: {
    minimum: '16.8.0',
    excluded: {},
    pinned: ['16.8.0', '17.0.2', '18.3.1', '19.0.0'],
  },

  // Placeholders, until every release of each library has been run: the version
  // package.json installs today, as minimum and as the one pinned version.
  redux: { minimum: '5.0.1', excluded: {}, pinned: ['5.0.1'] },
  'redux-toolkit': { minimum: '2.15.0', excluded: {}, pinned: ['2.15.0'] },
  zustand: { minimum: '5.1.0', excluded: {}, pinned: ['5.1.0'] },
  mobx: { minimum: '7.1.7', excluded: {}, pinned: ['7.1.7'] },
  valtio: { minimum: '2.3.2', excluded: {}, pinned: ['2.3.2'] },
  jotai: { minimum: '3.0.2', excluded: {}, pinned: ['3.0.2'] },
  recoil: { minimum: '0.7.7', excluded: {}, pinned: ['0.7.7'] },
  'legend-state-2': { minimum: '2.1.15', excluded: {}, pinned: ['2.1.15'] },
  'legend-state-3': { minimum: '3.0.0-beta.48', excluded: {}, pinned: ['3.0.0-beta.48'] },
};
