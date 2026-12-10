#!/usr/bin/env node
/**
 * Publishes the first version of a release series: `releaseSeries.firstVersion` in
 * release.config.js (`0.1.0-alpha.0`, `0.1.0-beta.0`, `0.1.0` or `1.0.0`).
 *
 * Usage: node .github/scripts/start-release-series.mjs [--rehearse]
 *
 * Why this exists: semantic-release cannot give a series its first number. It starts a series of
 * prereleases at `-alpha.1` (never `-alpha.0`) and a series of real releases at `1.0.0`, and hands
 * its plugins a copy of the version, so no plugin can change it. Once a series has a tag, though,
 * semantic-release counts on from it. So this script publishes the first version and tags it
 * exactly as semantic-release tags a release (the tag, and the git note that names its channel),
 * and every later release of the series is semantic-release's.
 *
 * release.yml runs it in every release run, right before semantic-release. It does nothing once
 * the tag of `firstVersion` exists, so after the first run of a series it is a no-op. It is safe
 * to run again after a failure: a version npm already has is not published twice, only tagged.
 *
 * `--rehearse` does every git step against `origin`, and prints the npm and GitHub commands
 * instead of running them (for trying a series change in a scratch repository).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import releaseConfig, { releaseSeries } from '../../release.config.js';

const isRehearsal = process.argv.includes('--rehearse');

// `git notes add` makes a commit, and the release job sets no committer: git would guess one from
// the machine, or refuse where it cannot. semantic-release gives git these names when nobody set
// any, so its notes and the ones written here have one author.
const commandEnvironment = {
  GIT_AUTHOR_NAME: 'semantic-release-bot',
  GIT_AUTHOR_EMAIL: '32174276+semantic-release-bot@users.noreply.github.com',
  GIT_COMMITTER_NAME: 'semantic-release-bot',
  GIT_COMMITTER_EMAIL: '32174276+semantic-release-bot@users.noreply.github.com',
  ...process.env,
};

/** Runs a command and returns its standard output, trimmed. */
function run(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    env: commandEnvironment,
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

/** Runs a command that changes something outside this repository, or prints it in a rehearsal. */
function runOutside(command, args) {
  if (isRehearsal) {
    console.log(`[rehearsal] would run: ${command} ${args.join(' ')}`);
    return;
  }
  execFileSync(command, args, { env: commandEnvironment, stdio: 'inherit' });
}

/**
 * The channel semantic-release gives a release of `main`, worked out from the same configuration,
 * so the note this script writes is the one semantic-release would write: the dist-tag's name, or
 * `null` for npm's `latest` tag (semantic-release's default channel).
 */
function readMainChannel() {
  const mainBranch = releaseConfig.branches.find(
    (branch) => branch === 'main' || branch.name === 'main',
  );
  if (typeof mainBranch === 'string' || !mainBranch.channel) {
    return null;
  }
  return mainBranch.channel;
}

/** Whether npm already has this version (a run that published and then failed to tag). */
function isOnNpm(packageName, version) {
  if (isRehearsal) {
    console.log(`[rehearsal] would ask npm whether ${packageName}@${version} is published`);
    return false;
  }
  try {
    return run('npm', ['view', `${packageName}@${version}`, 'version']) === version;
  } catch {
    // `npm view` fails with E404 while the package has never been published
    return false;
  }
}

const { firstVersion, prerelease } = releaseSeries;
const gitTag = `v${firstVersion}`;

if (run('git', ['tag', '--list', gitTag]) !== '') {
  console.log(
    `${gitTag} exists: the series has started, and semantic-release numbers its releases.`,
  );
  process.exit(0);
}

const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
if (packageJson.version !== firstVersion) {
  console.error(
    `release.config.js starts a series at ${firstVersion}, but package.json says ${packageJson.version}. ` +
      `Set "version" in package.json to ${firstVersion} in the same commit (CONTRIBUTING.md).`,
  );
  process.exit(1);
}

const channel = readMainChannel();
const distTag = channel ?? 'latest';

/**
 * How `npm publish` logs in. With Trusted Publishing npm does it by itself (OIDC). The very first
 * publish of a package cannot use it, because npm sets Trusted Publishing up only for a package
 * that exists, so that run has an `NPM_TOKEN` (SETUP_CHECKLIST.md), which npm reads from a file.
 */
function readLoginArguments() {
  if (!process.env.NPM_TOKEN) {
    return [];
  }
  const userConfig = join(mkdtempSync(join(tmpdir(), 'start-release-series-')), '.npmrc');
  // npm puts the variable's value in place of `${NPM_TOKEN}`, so the token is never in the file
  writeFileSync(userConfig, '//registry.npmjs.org/:_authToken=${NPM_TOKEN}\n');
  return ['--userconfig', userConfig];
}

if (isOnNpm(packageJson.name, firstVersion)) {
  console.log(`${packageJson.name}@${firstVersion} is on npm already: tagging it only.`);
} else {
  // `--tag` is always given: npm 11 refuses to publish a prerelease without one. npm also
  // refuses to attest the provenance of a package it has never seen unless the package says it
  // is public, which `publishConfig.access` in package.json does.
  runOutside('npm', ['publish', '--tag', distTag, ...readLoginArguments()]);
}

// The tag, then the note semantic-release reads to know the tag's channel: without it a release
// on the `alpha` tag would not count as the last one of its series. Both are pushed, as
// semantic-release pushes them, under the same names (refs/notes/semantic-release-<tag>).
const noteRef = `semantic-release-${gitTag}`;
const note = JSON.stringify({ channels: [channel] });
run('git', ['tag', gitTag, 'HEAD']);
run('git', ['notes', '--ref', noteRef, 'add', '-f', '-m', note, gitTag]);
run('git', ['push', 'origin', `refs/tags/${gitTag}`, `refs/notes/${noteRef}`]);
console.log(`Tagged ${gitTag} on the ${distTag} dist-tag.`);

// The GitHub release, marked as a prerelease as semantic-release marks one of a prerelease series
const releaseNotes = prerelease
  ? `The first ${prerelease} release. Later releases list their changes in their own notes.`
  : `The first release. Later releases list their changes in their own notes.`;
const releaseArguments = ['release', 'create', gitTag, '--verify-tag', '--title', gitTag];
releaseArguments.push('--notes', releaseNotes, 'BENCHMARKS.md#Performance Benchmarks');
releaseArguments.push(prerelease ? '--prerelease' : '--latest');
runOutside('gh', releaseArguments);
