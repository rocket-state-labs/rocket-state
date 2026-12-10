/// <reference types="vite/client" />
/**
 * The versions of the docs, as a page in the browser sees them.
 *
 * Every version is its own build of the site (see `docs/.vitepress/docsVersion.ts`), so a build
 * cannot know at build time which versions come after it. `docs/scripts/build-versions.mjs`
 * writes one `versions.json` at the root of the site when it puts the builds together, and
 * every build reads it from there: a build from last year lists this year's versions.
 *
 * `versions.json` is read by builds that are never rebuilt, so its shape is fixed for good:
 *
 *   { "versions": [
 *       { "label": "1.4", "path": "", "pages": ["", "learn/install", "why/", ...] },
 *       { "label": "0.9", "path": "v/0/", "pages": [...] } ] }
 *
 * The first entry is the newest; `path` is where that version lives, relative to the site root;
 * `pages` are the pages it has, relative to `path` (without it, every page is taken to exist).
 * A field may be added; none may be renamed or take another meaning.
 */
import type { DefaultTheme } from 'vitepress';

/** What the config tells the theme about this build (`themeConfig.docsVersion`) */
export interface DocsVersionInfo {
  /** The version this build shows, such as `1.4` */
  label: string;
  /** The root of the whole site, where `versions.json` is */
  siteRoot: string;
  /** Whether this build is the newest version */
  isLatest: boolean;
  /** This build's first doc page, relative to its base (`learn/install`) */
  startPage: string;
  /** The release notes on GitHub, when the repository is known */
  releaseNotes?: string;
}

export interface RocketThemeConfig extends DefaultTheme.Config {
  docsVersion: DocsVersionInfo;
}

/** One entry of `versions.json` */
export interface ListedVersion {
  label: string;
  /** Relative to the site root: empty for the newest, `v/0/` for an older one */
  path: string;
  /** The pages this version has, relative to `path`: `learn/install`, `why/`, `` for its root */
  pages?: string[];
}

let versionsRequest: Promise<ListedVersion[] | undefined> | undefined;

function isListedVersion(entry: unknown): entry is ListedVersion {
  if (typeof entry !== 'object' || entry === null) {
    return false;
  }
  const { label, path, pages } = entry as Record<string, unknown>;
  return (
    typeof label === 'string' &&
    typeof path === 'string' &&
    (pages === undefined ||
      (Array.isArray(pages) && pages.every((page) => typeof page === 'string')))
  );
}

/**
 * Reads `versions.json` once per page load. `undefined` when there is none: the dev server
 * has none (and is not asked, so that it logs no failed request), and neither has a build
 * served without `docs/scripts/build-versions.mjs`.
 */
function fetchVersions(siteRoot: string): Promise<ListedVersion[] | undefined> {
  if (import.meta.env.DEV) {
    return Promise.resolve(undefined);
  }
  versionsRequest ??= fetch(`${siteRoot}versions.json`, { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : undefined))
    .then((data: unknown) => {
      const versions = (data as { versions?: unknown } | undefined)?.versions;
      if (!Array.isArray(versions)) {
        return undefined;
      }
      const listed = versions.filter(isListedVersion);
      return listed.length > 0 ? listed : undefined;
    })
    .catch(() => undefined);
  return versionsRequest;
}

/**
 * The versions to offer, newest first. This build is always among them: without a
 * `versions.json` (a single build, `docs:dev`) it is the only one, and a build that was taken
 * off the list but is still open in a tab still says which version it is.
 */
export async function loadVersions(
  info: DocsVersionInfo,
  ownPath: string,
): Promise<ListedVersion[]> {
  const listed = (await fetchVersions(info.siteRoot)) ?? [];
  if (listed.some((version) => version.path === ownPath)) {
    return listed;
  }
  const own = { label: info.label, path: ownPath };
  return info.isLatest ? [own, ...listed] : [...listed, own];
}

/** Where this build lives inside the site: `''` for the newest, `v/0/` for an older one */
export function readOwnPath(info: DocsVersionInfo, base: string): string {
  return base.startsWith(info.siteRoot) ? base.slice(info.siteRoot.length) : '';
}

/** The page the reader is on, relative to its version's base (`learn/install`, `why/`) */
export function readPagePath(routePath: string, base: string): string {
  const path = routePath.startsWith(base) ? routePath.slice(base.length) : routePath;
  return path
    .replace(/^\/+/, '')
    .replace(/\.html$/, '')
    .replace(/(^|\/)index$/, '$1');
}

export interface VersionTarget {
  url: string;
  /** False when the page is not in that version, and `url` is the version's start */
  isSamePage: boolean;
}

/**
 * The same page in another version, or that version's start when it has no such page. Which
 * pages a version has is in `versions.json`: a version is a build of its own, and asking its
 * server for a page that is missing would log a failed request in the reader's console.
 */
export function findPageIn(
  info: DocsVersionInfo,
  version: ListedVersion,
  pagePath: string,
): VersionTarget {
  const versionRoot = `${info.siteRoot}${version.path}`;
  if (version.pages === undefined || version.pages.includes(pagePath)) {
    return { url: `${versionRoot}${pagePath}`, isSamePage: true };
  }
  return { url: versionRoot, isSamePage: false };
}
