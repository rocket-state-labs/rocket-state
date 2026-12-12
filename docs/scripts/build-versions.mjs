// Builds the whole docs site: the newest version from this tree at the site root, and every
// older version from its own git tag under `v/<version>/`, then writes `versions.json`, which
// the version menu of every build reads.
//
//   node docs/scripts/build-versions.mjs              builds into docs/.vitepress/dist
//   node docs/scripts/build-versions.mjs --plan       prints what it would build, builds nothing
//   node docs/scripts/build-versions.mjs --skip-latest
//                                                    leaves the newest build in dist as it is
//                                                    (made by `pnpm docs:build` just before)
//
// Why a build per tag, and not a copy of the Markdown: a page of the docs is more than its
// text. Its live demos run the library's source, its figures are read from the benchmark
// results and the size limits, and its samples are checked against the source's types. A
// build made from the tag shows all of these as they were in that release.
//
// Which versions are built (`docs/.vitepress/versions.config.json`):
//   - `granularity`: "major" (one entry per major version, built from its newest release) or
//     "minor" (one per minor version). The newest is always built from this tree, at the root.
//   - `removed`: versions taken off the site, written as they are listed ("0", or "1.2").
//   - `rebuild`: a number; raise it to build every older version again instead of taking it
//     from the cache.
// A tag whose tree has no `docs/.vitepress/docsVersion.ts` predates versioned docs: it cannot
// be built under a path of its own with a version menu and a notice, and is left out.
//
// Pre-releases (`v0.1.0-alpha.3`, `v2.0.0-beta.1`) are never an older version: each is replaced
// by the next, and a reader is never sent to one that was. While `main` is a pre-release the
// root shows it, labelled with its stage (`0.1 alpha`, by `docsVersion.ts`), and an older
// version is a release of an earlier major, as always.
//
// Environment: `DOCS_BASE` is the root of the whole site (`/`, or `/rocket-state/` for a
// fork); `DOCS_VERSIONS_CACHE` is where finished older builds are kept between runs on a
// developer's machine, by default `node_modules/.cache/rocket-state-docs`. (CI keeps none:
// the deploy job restores no cache, since a cache is something another job could plant.)
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(docsDir, '..');
const distDir = join(docsDir, '.vitepress', 'dist');
const configFile = join(docsDir, '.vitepress', 'versions.config.json');
const MARKER_FILE = 'docs/.vitepress/docsVersion.ts';
/** Cloudflare Pages refuses a site with more files than this */
const PAGES_LIMIT_FILES = 20000;

const args = new Set(process.argv.slice(2));
const siteRoot = asDirectory(process.env.DOCS_BASE ?? '/');
const cacheDir = resolve(
  repoRoot,
  process.env.DOCS_VERSIONS_CACHE ?? 'node_modules/.cache/rocket-state-docs',
);

function asDirectory(path) {
  const trimmed = path.replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}

function run(command, commandArgs, options = {}) {
  return execFileSync(command, commandArgs, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    ...options,
  });
}

/** `v1.4.2` gives [1, 4, 2]; a pre-release or anything else gives undefined */
function parseReleaseTag(tag) {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return match === null ? undefined : match.slice(1).map(Number);
}

/**
 * The release numbers of package.json's version: `1.4.2` gives [1, 4, 2], and so does the
 * pre-release `1.4.2-beta.1`, which comes before 1.4.2 and after every 1.4.1. (Split on dots, it
 * gave [1, 4, NaN, 1].)
 */
function parsePackageVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);
  if (match === null) {
    throw new Error(`package.json: "${version}" is not a version this script can read`);
  }
  return match.slice(1).map(Number);
}

function compareReleases(left, right) {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function readConfig() {
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  if (config.granularity !== 'major' && config.granularity !== 'minor') {
    throw new Error(`${configFile}: "granularity" must be "major" or "minor"`);
  }
  return {
    granularity: config.granularity,
    removed: new Set((config.removed ?? []).map(String)),
    rebuild: Number(config.rebuild ?? 0),
  };
}

/**
 * The older versions to build: per major (or minor) version, its newest release, newest
 * first. The version this tree is, and anything newer, is not among them: while this tree is
 * a pre-release of 2.0.0, every 2.x tag is.
 */
function planOlderVersions(config, currentRelease) {
  const keyOf = (release) =>
    config.granularity === 'major' ? `${release[0]}` : `${release[0]}.${release[1]}`;
  const currentKey = keyOf(currentRelease);
  const newestByKey = new Map();
  for (const tag of run('git', ['tag', '--list', 'v*']).split('\n').filter(Boolean)) {
    const release = parseReleaseTag(tag);
    if (release === undefined || compareReleases(release, currentRelease) >= 0) {
      continue;
    }
    const key = keyOf(release);
    if (key === currentKey) {
      continue;
    }
    const known = newestByKey.get(key);
    if (known === undefined || compareReleases(release, known.release) > 0) {
      newestByKey.set(key, { key, tag, release });
    }
  }
  return [...newestByKey.values()]
    .filter((version) => !config.removed.has(version.key))
    .sort((left, right) => compareReleases(right.release, left.release))
    .map((version) => ({
      ...version,
      label: `${version.release[0]}.${version.release[1]}`,
      path: `v/${version.key}/`,
      commit: run('git', ['rev-list', '-n', '1', version.tag]).trim(),
    }));
}

function hasMarker(commit) {
  try {
    run('git', ['cat-file', '-e', `${commit}:${MARKER_FILE}`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Builds one older version from its tag, in a worktree of its own, into `outDir` */
function buildFromTag(version, outDir) {
  const worktree = mkdtempSync(join(tmpdir(), `rocket-state-docs-${version.key}-`));
  console.log(`\n[versions] ${version.label}: building ${version.tag} in ${worktree}`);
  run('git', ['worktree', 'add', '--detach', worktree, version.commit], { stdio: 'inherit' });
  try {
    // HUSKY=0: the worktree shares the repository's git settings, which its install leaves alone
    run('pnpm', ['install', '--frozen-lockfile'], {
      cwd: worktree,
      stdio: 'inherit',
      env: { ...process.env, HUSKY: '0' },
    });
    run('pnpm', ['exec', 'vitepress', 'build', 'docs', '--outDir', outDir], {
      cwd: worktree,
      stdio: 'inherit',
      env: {
        ...process.env,
        DOCS_BASE: siteRoot,
        DOCS_VERSION_PATH: version.path,
        DOCS_VERSION: version.label,
      },
    });
  } finally {
    run('git', ['worktree', 'remove', '--force', worktree], { stdio: 'inherit' });
  }
}

/**
 * What only the newest version carries: the index for agents, the sitemap, the list of versions,
 * `robots.txt`, and `_redirects` and `_headers`, which Cloudflare Pages reads from the root
 * alone: an old tag's copy under `v/<major>/` would only be a stale list of its time. And the
 * blog, which is not versioned: a tag built after the blog leaves it out by itself
 * (`blogVersion.ts`), and this takes out what a tag's `docs/public/blog/` would bring.
 */
function stripLatestOnlyFiles(outDir) {
  for (const name of ['llms.txt', 'sitemap.xml', 'versions.json', '_redirects', '_headers', 'robots.txt', 'blog']) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

/**
 * The pages a build has, as the version menu names them: `learn/install` for
 * `learn/install.html`, `why/` for `why/index.html`, `` for the root.
 */
function listPages(buildDir, folder = '') {
  const pages = [];
  for (const entry of readdirSync(join(buildDir, folder), { withFileTypes: true })) {
    const relativePath = `${folder}${entry.name}`;
    if (entry.isDirectory()) {
      pages.push(...listPages(buildDir, `${relativePath}/`));
    } else if (entry.name.endsWith('.html') && relativePath !== '404.html') {
      pages.push(relativePath.replace(/\.html$/, '').replace(/(^|\/)index$/, '$1'));
    }
  }
  return pages.sort();
}

/**
 * The label the newest build shows, from the `versions.json` it wrote for itself (see
 * `buildEnd` in `config.ts`), so that the menu and the header always say the same.
 */
function readNewestLabel() {
  const ownList = JSON.parse(readFileSync(join(distDir, 'versions.json'), 'utf8'));
  const label = ownList.versions?.[0]?.label;
  if (typeof label !== 'string') {
    throw new Error(`${distDir}/versions.json does not name the newest version`);
  }
  return label;
}

function folderSize(path) {
  const stats = statSync(path);
  if (!stats.isDirectory()) {
    return stats.size;
  }
  return readdirSync(path).reduce((total, name) => total + folderSize(join(path, name)), 0);
}

function countFiles(path) {
  if (!statSync(path).isDirectory()) {
    return 1;
  }
  return readdirSync(path).reduce((total, name) => total + countFiles(join(path, name)), 0);
}

function main() {
  const config = readConfig();
  const packageVersion = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version;
  const currentRelease = parsePackageVersion(packageVersion);
  const planned = planOlderVersions(config, currentRelease);
  const older = planned.filter((version) => {
    if (hasMarker(version.commit)) {
      return true;
    }
    console.warn(
      `[versions] ${version.label} (${version.tag}) is left out: its tree has no ${MARKER_FILE}, ` +
        'so it predates versioned docs',
    );
    return false;
  });

  console.log(`[versions] newest: ${packageVersion}, at ${siteRoot}, from this tree`);
  for (const version of older) {
    // One line per older build, and nothing else on such lines: CI names its cache after them
    console.log(
      `[versions] older:  ${version.label}, at ${siteRoot}${version.path}, ` +
        `from ${version.tag} (${version.commit})`,
    );
  }
  if (args.has('--plan')) {
    return;
  }

  if (args.has('--skip-latest')) {
    if (!existsSync(join(distDir, 'index.html'))) {
      throw new Error(`--skip-latest needs a build in ${distDir}: run pnpm docs:build first`);
    }
  } else {
    // The newest is checked as every build of the site is (`docs:check`), then built. Its
    // label is its own (`docsVersion.ts` reads package.json): `0.1 alpha` for a pre-release
    run('pnpm', ['docs:build'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        DOCS_BASE: siteRoot,
        DOCS_VERSION_PATH: '',
      },
    });
  }

  // Older versions are put in afresh: one taken off the list leaves nothing behind
  rmSync(join(distDir, 'v'), { recursive: true, force: true });
  const versions = [{ label: readNewestLabel(), path: '', pages: listPages(distDir) }];

  mkdirSync(cacheDir, { recursive: true });
  const keptInCache = new Set();
  for (const version of older) {
    // A tag never moves, so its build is made once and then taken from the cache; the site
    // root and `rebuild` are part of the name because they change what is built
    const cacheName = `${version.key}-${version.commit.slice(0, 12)}-${siteRoot.replace(/\//g, '_')}-${config.rebuild}`;
    const cached = join(cacheDir, cacheName);
    keptInCache.add(cacheName);
    if (existsSync(cached)) {
      console.log(`[versions] ${version.label}: taken from the cache (${cacheName})`);
    } else {
      const building = `${cached}.partial`;
      rmSync(building, { recursive: true, force: true });
      buildFromTag(version, building);
      stripLatestOnlyFiles(building);
      renameSync(building, cached);
    }
    const target = join(distDir, version.path);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(dirname(target), { recursive: true });
    cpSync(cached, target, { recursive: true });
    // (Again on the copy, for a build cached before a name was added to that list)
    stripLatestOnlyFiles(target);
    versions.push({ label: version.label, path: version.path, pages: listPages(cached) });
  }
  // The cache keeps what this run used and nothing else, so it does not grow for ever
  for (const name of readdirSync(cacheDir)) {
    if (!keptInCache.has(name)) {
      rmSync(join(cacheDir, name), { recursive: true, force: true });
    }
  }

  // The shape of this file is read by builds that are never rebuilt: see `theme/versions.ts`
  writeFileSync(join(distDir, 'versions.json'), `${JSON.stringify({ versions })}\n`);
  console.log(
    `[versions] wrote versions.json: ${versions.map((version) => version.label).join(', ')}`,
  );

  const fileCount = countFiles(distDir);
  const sizeText = `${(folderSize(distDir) / 1024 ** 2).toFixed(0)} MB in ${fileCount} files`;
  if (fileCount > PAGES_LIMIT_FILES * 0.8) {
    console.warn(
      `[versions] the site is ${sizeText}, close to Cloudflare Pages' ${PAGES_LIMIT_FILES} files: ` +
        `remove an old version in ${configFile}`,
    );
  } else {
    console.log(`[versions] the site is ${sizeText}`);
  }
}

main();
