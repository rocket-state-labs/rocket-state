import { createRequire } from 'node:module';

/**
 * The release of Valtio the tests run against, for the behaviours that differ from one
 * release to another (each is named where it is used). The tests pass on every release
 * from 1.0.0 on, with `valtio` installed at that release, but 1.1.1 to 1.2.0, which Node
 * cannot import (their ES module build asks CommonJS `proxy-compare` for named exports).
 */
const valtioPackage = createRequire(import.meta.url)('valtio/package.json') as Record<
  string,
  string
>;
// (In brackets: the published build shortens a property named `version`, and so does
// the run of the tests with the build's short names)
const valtioVersion = valtioPackage['version'];

const [major, minor, patch] = valtioVersion.split('.').map(Number);

/** `1` for Valtio 1, `2` for Valtio 2. */
export const valtioMajor = major;

/** `true` for a release of Valtio 1 from `fromRelease` to `toRelease` (`'1.7.3'`), both included. */
export function isValtio1Between(fromRelease: string, toRelease: string): boolean {
  const releaseNumber = (release: string) => {
    const [, releaseMinor, releasePatch] = release.split('.').map(Number);
    return releaseMinor * 1000 + releasePatch;
  };
  const installed = minor * 1000 + patch;
  return (
    major === 1 && installed >= releaseNumber(fromRelease) && installed <= releaseNumber(toRelease)
  );
}
