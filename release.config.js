/**
 * semantic-release configuration (run by .github/workflows/release.yml, which a maintainer starts
 * by hand: nothing is released by a push).
 *
 * The package is published in series: alpha (`0.1.0-alpha.0`, `0.1.0-alpha.1`, ...), then beta,
 * then real releases. `releaseSeries` below says which series a release of `main` belongs to;
 * moving to the next series is a change of that object alone (CONTRIBUTING.md, "Moving from alpha to beta,
 * and to the real release").
 *
 * semantic-release numbers every release but the first of a series. It cannot number that one as
 * this project's numbering does: it starts a series of prereleases at `-alpha.1`, never `-alpha.0`,
 * and a series of real releases at `1.0.0`, and it hands plugins a copy of the version, so no
 * plugin can change it. So `.github/scripts/start-release-series.mjs` publishes
 * `releaseSeries.firstVersion` and tags it the way semantic-release tags a release, and
 * semantic-release counts on from that tag: `0.1.0-alpha.0` is followed by `0.1.0-alpha.1`,
 * whatever the commits are.
 *
 * Release rules: the commit-analyzer defaults, and one rule of our own below 1.0.0:
 *   - breaking change (`feat!:` or a `BREAKING CHANGE:` footer) -> major, or minor below 1.0.0
 *   - `feat:` -> minor
 *   - `fix:`, `perf:`, `revert:` -> patch
 *   - `docs:`, `chore:` (incl. `chore(deps):`), `test:`, `refactor:`, `ci:`,
 *     `build:`, `style:` -> no release (no default rule matches them)
 * In a prerelease series each of patch, minor and (below 1.0.0) breaking adds one to the last
 * number: `0.1.0-alpha.3` -> `0.1.0-alpha.4`. A major would start `1.0.0-alpha.1`, which is why a
 * breaking change counts as a minor below 1.0.0.
 *
 * The `conventionalcommits` preset is used instead of the default `angular`
 * one because only it understands the `!` breaking-change marker (`feat!:`),
 * and it is the same grammar commitlint's config-conventional enforces.
 *
 * A release pushes a tag, its git note and a GitHub Release, and no commit: every commit on
 * `main` is merged by a maintainer, so there is no `@semantic-release/git` and no CHANGELOG.md.
 * The notes of a release are on its GitHub Release. The package npm gets carries the released
 * version (`@semantic-release/npm` writes it into the job's copy of package.json before it
 * publishes); `version` in the repository's package.json stays the first version of the series.
 */

/**
 * The series a release of `main` belongs to now.
 *   - `prerelease`: `'alpha'`, then `'beta'`; `false` once `main` publishes real releases.
 *   - `firstVersion`: the first version of the series, which the start script publishes. Once its
 *     tag exists the field is read no more, until the next series names another version.
 *   - `distTag`: the npm dist-tag every release of a prerelease series is published under.
 *     Real releases are always published under `latest`.
 */
export const releaseSeries = {
  prerelease: 'alpha',
  firstVersion: '0.1.0-alpha.0',
  distTag: 'latest',
};

// A breaking change below 1.0.0 raises the minor number, as is usual for 0.x versions, so that a
// prerelease never jumps from `0.1.0-alpha.3` to `1.0.0-alpha.1`. From `1.0.0` on it is a major.
const isBelowOne = releaseSeries.firstVersion.startsWith('0.');
const releaseRules = isBelowOne ? [{ breaking: true, release: 'minor' }] : [];

// npm's `latest` tag is semantic-release's default channel, which `channel: false` names.
const mainChannel = releaseSeries.distTag === 'latest' ? false : releaseSeries.distTag;

// While `main` publishes prereleases, semantic-release also needs a branch it could publish real
// releases from, or it refuses to run (ERELEASEBRANCHES). `stable` is that branch: it is created
// once on GitHub (SETUP_CHECKLIST.md), nothing is pushed to it, and no workflow releases from it.
const prereleaseBranches = [
  'stable',
  { name: 'main', prerelease: releaseSeries.prerelease, channel: mainChannel },
];
const branches = releaseSeries.prerelease ? prereleaseBranches : ['main'];

// The sections of a release's notes. Only `effect: 'hidden'` hides a type in this preset;
// release types are decided by commit-analyzer above, not by this list.
// docs/chore/test are listed in the notes.
const changelogTypes = [
  { type: 'feat', section: 'Features' },
  { type: 'feature', section: 'Features' },
  { type: 'fix', section: 'Bug Fixes' },
  { type: 'perf', section: 'Performance Improvements' },
  { type: 'revert', section: 'Reverts' },
  { type: 'docs', section: 'Documentation', effect: 'visible' },
  { type: 'chore', section: 'Miscellaneous Chores', effect: 'visible' },
  { type: 'test', section: 'Tests', effect: 'visible' },
  { type: 'refactor', section: 'Code Refactoring', effect: 'hidden' },
  { type: 'style', section: 'Styles', effect: 'hidden' },
  { type: 'build', section: 'Build System', effect: 'hidden' },
  { type: 'ci', section: 'Continuous Integration', effect: 'hidden' },
];

export default {
  branches,
  plugins: [
    ['@semantic-release/commit-analyzer', { preset: 'conventionalcommits', releaseRules }],
    [
      '@semantic-release/release-notes-generator',
      { preset: 'conventionalcommits', presetConfig: { types: changelogTypes } },
    ],
    // Provenance comes from npm Trusted Publishing (automatic) and from
    // NPM_CONFIG_PROVENANCE=true in release.yml; this plugin has no
    // `provenance` option of its own.
    '@semantic-release/npm',
    [
      '@semantic-release/github',
      {
        assets: [{ path: 'BENCHMARKS.md', label: 'Performance Benchmarks' }],
      },
    ],
  ],
};
