import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Which version of the docs this build is, and where it is served.
 *
 * Every version of the docs is its own build of the site, made from its own git tag, so that
 * its live demos run that release's source and its figures are that release's figures. The
 * newest is built from `main` and served at the root of the site; an older one is built by
 * `docs/scripts/build-versions.mjs` from its tag and served under `v/<version>/`. That script
 * hands each build three variables:
 *
 *   DOCS_BASE          where the whole site lives (`/` on rocket-state.com, `/rocket-state/`
 *                      for a preview under a sub-path). It meant the same before versions existed.
 *   DOCS_VERSION_PATH  where this version lives inside the site: empty for the newest,
 *                      `v/1/` for an older one.
 *   DOCS_VERSION       the version the reader is shown (`1.4`). Without it, the version of
 *                      package.json, which the release commit keeps up to date, as
 *                      `toDocsLabel` shows it (`1.4`, or `0.1 alpha` for a pre-release).
 *
 * This file is also how the script knows that a tag can be built as an older version: a tag
 * whose tree does not have it predates versioned docs, and is left out.
 */
export interface DocsVersion {
  /** The version the reader is shown, such as `1.4`, or `0.1 alpha` for a pre-release */
  label: string;
  /** The root of the whole site, where `versions.json` is: `/`, or a fork's `/rocket-state/` */
  siteRoot: string;
  /** Where this build is served: the site root, plus `v/<version>/` for an older version */
  base: string;
  /** Whether this build is the newest version, served at the site root */
  isLatest: boolean;
}

function readPackageVersion(): string {
  const packageUrl = new URL('../../package.json', import.meta.url);
  const packageJson = JSON.parse(readFileSync(fileURLToPath(packageUrl), 'utf8')) as {
    version: string;
  };
  return packageJson.version;
}

/**
 * The version the reader is shown. A release is shown by its major and minor (`1.4.2` is
 * `1.4`): a patch changes no page. A pre-release also names its stage (`0.1.0-alpha.3` is
 * `0.1 alpha`, `2.0.0-rc.1` is `2.0 rc`), so that its pages are never taken for a release's;
 * its number is left out, as a patch's is (the release notes name it). A stage that is only
 * a number (`1.0.0-0`) is shown as `pre-release`. Anything that is no version is shown as it is.
 */
export function toDocsLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (parts === null) {
    return version;
  }
  const [, major, minor, prerelease] = parts;
  const majorMinor = `${major}.${minor}`;
  if (prerelease === undefined) {
    return majorMinor;
  }
  const stage = prerelease.split('.')[0];
  return /^\d+$/.test(stage) ? `${majorMinor} pre-release` : `${majorMinor} ${stage}`;
}

/** A path that both starts and ends with one slash, whatever was given */
function asDirectory(path: string): string {
  const trimmed = path.replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}

export function readDocsVersion(): DocsVersion {
  const siteRoot = asDirectory(process.env.DOCS_BASE ?? '/');
  const versionPath = (process.env.DOCS_VERSION_PATH ?? '').replace(/^\/+|\/+$/g, '');
  const label = process.env.DOCS_VERSION ?? toDocsLabel(readPackageVersion());
  return {
    label,
    siteRoot,
    base: versionPath === '' ? siteRoot : `${siteRoot}${versionPath}/`,
    isLatest: versionPath === '',
  };
}
