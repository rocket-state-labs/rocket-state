import { createRequire } from 'node:module';

/**
 * The releases of XState and of XState Store the tests run against, for the behaviours
 * that differ from one release to another (each is named where it is used). The tests
 * pass on every release of XState from 5.0.0 on, and of XState Store from 1.0.0 on.
 */
const requireFromTests = createRequire(import.meta.url);

/** (In brackets: the build shortens a property named `version`, and so does the tests' run with its short names) */
function installedRelease(packageName: string): number[] {
  const manifest = requireFromTests(`${packageName}/package.json`) as Record<string, string>;
  return manifest['version'].split(/[.-]/).slice(0, 3).map(Number);
}

function isAtLeast(installed: number[], release: string): boolean {
  const wanted = release.split('.').map(Number);
  const firstDifference = installed.findIndex((part, index) => part !== wanted[index]);
  return firstDifference === -1 || installed[firstDifference] > wanted[firstDifference];
}

const xstateRelease = installedRelease('xstate');
const xstateStoreRelease = installedRelease('@xstate/store');

/** `true` when the installed XState is `release` (`'5.14.0'`) or later. */
export function isXStateAtLeast(release: string): boolean {
  return isAtLeast(xstateRelease, release);
}

/** `true` when the installed XState Store is `release` (`'2.2.0'`) or later. */
export function isXStateStoreAtLeast(release: string): boolean {
  return isAtLeast(xstateStoreRelease, release);
}

/** The major of the installed XState Store: `createStore` changed its arguments in 3.0.0. */
export const xstateStoreMajor = xstateStoreRelease[0];
