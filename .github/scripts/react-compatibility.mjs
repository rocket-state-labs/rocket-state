#!/usr/bin/env node
/**
 * React compatibility watchdog (run by .github/workflows/react-compatibility.yml).
 *
 * 1. Reads the verified React versions from the README.md table between
 *    `<!-- REACT_COMPAT_START -->` and `<!-- REACT_COMPAT_END -->`.
 * 2. Lists every stable React release >= 16.8.0 on npm that is not verified yet
 *    (newest first, capped per run so a large backlog drains over several days).
 * 3. For each candidate: installs it on top of the locked dependencies, runs
 *    `pnpm test:coverage`, then restores package.json / pnpm-lock.yaml and
 *    reinstalls, so candidates never contaminate each other.
 * 4. Passing versions get a README row and their open failure issue is closed;
 *    failing versions get an issue (unless one is already open).
 * 5. Commits README.md to the branch `automation/react-compatibility` (never to
 *    `main`: only a maintainer merges) and opens an issue with the link that turns
 *    that branch into a pull request.
 *
 * Every external command is run with an argument array (`execFileSync`), never
 * through a shell, and every version is validated before it is used.
 *
 * The pure helpers are exported so they can be unit-tested without running the
 * watchdog: importing this module has no side effects.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const START_MARKER = '<!-- REACT_COMPAT_START -->';
export const END_MARKER = '<!-- REACT_COMPAT_END -->';
export const STABLE_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
export const MINIMUM_SUPPORTED_VERSION = '16.8.0';
export const DEFAULT_MAX_VERSIONS_PER_RUN = 15;
export const README_COMMIT_MESSAGE = 'docs: verify compatibility with new React release(s)';
/** Where the README change waits for a maintainer: replaced by every run, so it is always `main` plus one commit. */
export const REVIEW_BRANCH = 'automation/react-compatibility';
export const REVIEW_ISSUE_TITLE = 'New React release(s) verified: merge the README update';
export const ISSUE_LABELS = ['compatibility', 'react'];

const VERIFIED_MARKER_PATTERN = /<!-- react-verified:(\d+\.\d+\.\d+) -->/g;
const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';
const LOCKED_FILES = ['package.json', 'pnpm-lock.yaml'];

// ---------------------------------------------------------------------------
// Pure helpers (no I/O)
// ---------------------------------------------------------------------------

/** Returns true for a plain `major.minor.patch` version (no prerelease or build tag). */
export function isStableVersion(version) {
  return typeof version === 'string' && STABLE_VERSION_PATTERN.test(version);
}

/** Splits a stable version into numbers, or returns null for anything else. */
export function parseVersion(version) {
  if (!isStableVersion(version)) {
    return null;
  }
  return version.split('.').map(Number);
}

/** Sort comparator: newest version first. */
export function compareVersionsDescending(leftVersion, rightVersion) {
  const leftParts = parseVersion(leftVersion);
  const rightParts = parseVersion(rightVersion);
  for (let index = 0; index < 3; index += 1) {
    const difference = rightParts[index] - leftParts[index];
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

/** True when the version is stable and >= 16.8.0 (the first React with hooks). */
export function isSupportedVersion(version) {
  if (!isStableVersion(version)) {
    return false;
  }
  return compareVersionsDescending(version, MINIMUM_SUPPORTED_VERSION) <= 0;
}

/** True when README.md has both markers, start before end. */
export function hasCompatibilityMarkers(readme) {
  const startIndex = readme.indexOf(START_MARKER);
  if (startIndex === -1) {
    return false;
  }
  return readme.indexOf(END_MARKER, startIndex + START_MARKER.length) !== -1;
}

/** Returns the text between the markers, or null when the markers are missing. */
export function getCompatibilitySection(readme) {
  if (!hasCompatibilityMarkers(readme)) {
    return null;
  }
  const sectionStart = readme.indexOf(START_MARKER) + START_MARKER.length;
  const sectionEnd = readme.indexOf(END_MARKER, sectionStart);
  return readme.slice(sectionStart, sectionEnd);
}

/** Reads the `<!-- react-verified:x.y.z -->` markers inside the compatibility section. */
export function parseVerifiedVersions(readme) {
  const section = getCompatibilitySection(readme);
  if (section === null) {
    return new Set();
  }
  const verifiedVersions = new Set();
  for (const match of section.matchAll(VERIFIED_MARKER_PATTERN)) {
    // match[1] is the captured version; match[0] would be the whole comment.
    verifiedVersions.add(match[1]);
  }
  return verifiedVersions;
}

/**
 * Picks the versions to test this run: published for both `react` and
 * `react-dom`, stable, >= 16.8.0, not verified yet, newest first, capped.
 */
export function selectUntestedVersions({
  reactVersions,
  reactDomVersions,
  verifiedVersions,
  limit = DEFAULT_MAX_VERSIONS_PER_RUN,
}) {
  const reactDomVersionSet = new Set(reactDomVersions);
  const candidates = new Set();
  for (const version of reactVersions) {
    if (!isSupportedVersion(version)) {
      continue;
    }
    if (!reactDomVersionSet.has(version)) {
      continue;
    }
    if (verifiedVersions.has(version)) {
      continue;
    }
    candidates.add(version);
  }
  return [...candidates].sort(compareVersionsDescending).slice(0, limit);
}

/** Formats a date as `YYYY-MM-DD` (UTC). */
export function formatDate(date) {
  return date.toISOString().split('T')[0];
}

/** One table row in the exact format the README markers expect. */
export function buildCompatibilityRow(version, dateText) {
  return `| \`${version}\` | ✅ Verified | ${dateText} | <!-- react-verified:${version} -->`;
}

/**
 * Inserts a verified row directly before the end marker. Returns the README
 * unchanged when the version is already verified or the markers are missing,
 * so running it twice never duplicates a row.
 */
export function insertVerifiedRow(readme, version, dateText) {
  if (!isStableVersion(version)) {
    throw new Error(`Refusing to insert invalid React version: ${JSON.stringify(version)}`);
  }
  if (!hasCompatibilityMarkers(readme)) {
    return readme;
  }
  if (parseVerifiedVersions(readme).has(version)) {
    return readme;
  }
  const sectionStart = readme.indexOf(START_MARKER) + START_MARKER.length;
  const endIndex = readme.indexOf(END_MARKER, sectionStart);
  const beforeEnd = readme.slice(0, endIndex);
  const fromEnd = readme.slice(endIndex);
  // Keep the row on its own line even if the end marker shares a line with the table.
  const separator = beforeEnd.endsWith('\n') ? '' : '\n';
  return `${beforeEnd}${separator}${buildCompatibilityRow(version, dateText)}\n${fromEnd}`;
}

/** Exact title used to find, open and close failure issues. */
export function issueTitleFor(version) {
  return `Compatibility failure with React ${version}`;
}

/** Issue numbers from `gh issue list --json number,title` whose title matches exactly. */
export function findMatchingIssueNumbers(issues, version) {
  const expectedTitle = issueTitleFor(version);
  return issues.filter((issue) => issue.title === expectedTitle).map((issue) => issue.number);
}

/** Parses the per-run cap from the environment, falling back to the default. */
export function parseMaxVersions(rawValue) {
  const parsedValue = Number.parseInt(rawValue ?? '', 10);
  if (!Number.isInteger(parsedValue) || parsedValue < 1) {
    return DEFAULT_MAX_VERSIONS_PER_RUN;
  }
  return parsedValue;
}

// ---------------------------------------------------------------------------
// Side-effecting steps (only used by main())
// ---------------------------------------------------------------------------

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: 'inherit', ...options });
}

function capture(command, args) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function listPublishedVersions(packageName) {
  const versions = JSON.parse(capture('npm', ['view', packageName, 'versions', '--json']));
  return Array.isArray(versions) ? versions : [versions];
}

function getRunUrl() {
  const serverUrl = process.env.GITHUB_SERVER_URL ?? 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  if (!repository || !runId) {
    return '(local run)';
  }
  return `${serverUrl}/${repository}/actions/runs/${runId}`;
}

function assertSafeVersion(version) {
  if (!isStableVersion(version)) {
    throw new Error(`Unexpected React version string: ${JSON.stringify(version)}`);
  }
}

/** Puts package.json / pnpm-lock.yaml / node_modules back to the locked baseline. */
function restoreBaseline() {
  run('git', ['checkout', '--', ...LOCKED_FILES]);
  run('pnpm', ['install', '--frozen-lockfile']);
}

/**
 * Returns 'passed', 'failed' (the test suite failed) or 'skipped' (the
 * candidate could not be installed, e.g. a registry hiccup: retried next run).
 */
function testVersion(version) {
  assertSafeVersion(version);
  try {
    run('pnpm', ['add', '-D', `react@${version}`, `react-dom@${version}`]);
  } catch {
    console.log(
      `::warning::Could not install React ${version}; it will be retried on the next run.`,
    );
    return 'skipped';
  }
  try {
    run('pnpm', ['test:coverage']);
    return 'passed';
  } catch {
    return 'failed';
  }
}

function listOpenIssueNumbers(version) {
  const rawIssues = capture('gh', [
    'issue',
    'list',
    '--state',
    'open',
    '--search',
    `"${issueTitleFor(version)}" in:title`,
    '--json',
    'number,title',
    '--limit',
    '100',
  ]);
  return findMatchingIssueNumbers(JSON.parse(rawIssues), version);
}

function closeIssuesFor(version, runUrl) {
  for (const issueNumber of listOpenIssueNumbers(version)) {
    run('gh', [
      'issue',
      'close',
      String(issueNumber),
      '--comment',
      `✅ Verified passing against React ${version} in run ${runUrl}`,
    ]);
  }
}

function openIssueFor(version, runUrl) {
  if (listOpenIssueNumbers(version).length > 0) {
    console.log(`An issue for React ${version} is already open; not opening another.`);
    return;
  }
  const issueArgs = [
    'issue',
    'create',
    '--title',
    issueTitleFor(version),
    '--body',
    `Automated compatibility check failed when running the full test & coverage suite against react@${version}.\n\nRun: ${runUrl}`,
  ];
  try {
    run('gh', [...issueArgs, '--label', ISSUE_LABELS.join(',')]);
  } catch {
    // Most likely the labels do not exist yet (see SETUP_CHECKLIST.md). An
    // unlabelled issue is still better than a silent failure.
    console.log('::warning::Creating the labelled issue failed; retrying without labels.');
    run('gh', issueArgs);
  }
}

/**
 * Commits README.md and pushes the commit to the review branch, which is replaced: it
 * is always the commit this run started from plus this one. Returns false when the
 * README did not change.
 */
function pushReadmeForReview() {
  const pendingChanges = capture('git', ['status', '--porcelain', '--', 'README.md']).trim();
  if (pendingChanges === '') {
    console.log('README.md is unchanged; nothing to commit.');
    return false;
  }
  run('git', ['config', 'user.name', BOT_NAME]);
  run('git', ['config', 'user.email', BOT_EMAIL]);
  run('git', ['add', '--', 'README.md']);
  run('git', ['commit', '-m', README_COMMIT_MESSAGE]);
  run('git', ['push', '--force', 'origin', `HEAD:refs/heads/${REVIEW_BRANCH}`]);
  return true;
}

/**
 * Tells a maintainer that the README update waits on the review branch. A pull request
 * a person opens runs the checks; one opened by this job's token would not, so the
 * issue carries the link that opens it. One open issue is enough: the branch is
 * replaced by every run, so a later run adds a comment instead of another issue.
 */
function askForReadmeMerge(baseBranch, passedVersions, runUrl) {
  const serverUrl = process.env.GITHUB_SERVER_URL ?? 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY;
  const compareUrl = `${serverUrl}/${repository}/compare/${baseBranch}...${REVIEW_BRANCH}?expand=1`;
  const body =
    `The full test and coverage suite passed against React ${passedVersions.join(', ')}.\n\n` +
    `The README's compatibility table is updated on the branch \`${REVIEW_BRANCH}\`. ` +
    `Open the pull request and merge it: ${compareUrl}\n\nRun: ${runUrl}`;
  const openIssues = JSON.parse(
    capture('gh', [
      'issue',
      'list',
      '--state',
      'open',
      '--search',
      `"${REVIEW_ISSUE_TITLE}" in:title`,
      '--json',
      'number,title',
      '--limit',
      '100',
    ]),
  ).filter((issue) => issue.title === REVIEW_ISSUE_TITLE);
  if (openIssues.length > 0) {
    run('gh', ['issue', 'comment', String(openIssues[0].number), '--body', body]);
    return;
  }
  run('gh', ['issue', 'create', '--title', REVIEW_ISSUE_TITLE, '--body', body]);
}

export function main() {
  const readmePath = resolve('README.md');
  if (!existsSync(readmePath)) {
    console.log('README.md does not exist yet; nothing to verify. Exiting successfully.');
    return;
  }
  const originalReadme = readFileSync(readmePath, 'utf8');
  if (!hasCompatibilityMarkers(originalReadme)) {
    console.log(
      `README.md has no ${START_MARKER} / ${END_MARKER} markers yet; nothing to verify. Exiting successfully.`,
    );
    return;
  }

  const verifiedVersions = parseVerifiedVersions(originalReadme);
  const maxVersions = parseMaxVersions(process.env.REACT_COMPAT_MAX_VERSIONS);
  const untestedVersions = selectUntestedVersions({
    reactVersions: listPublishedVersions('react'),
    reactDomVersions: listPublishedVersions('react-dom'),
    verifiedVersions,
    limit: maxVersions,
  });
  console.log(`Already verified: ${[...verifiedVersions].join(', ') || '(none)'}`);
  console.log(`Testing this run (max ${maxVersions}): ${untestedVersions.join(', ') || '(none)'}`);
  if (untestedVersions.length === 0) {
    return;
  }

  const runUrl = getRunUrl();
  const todayText = formatDate(new Date());
  const passedVersions = [];
  const failedVersions = [];
  let updatedReadme = originalReadme;

  for (const version of untestedVersions) {
    console.log(`\n=== Testing compatibility against React ${version} ===`);
    let outcome;
    try {
      outcome = testVersion(version);
    } finally {
      // Always restore, even after a failure, so the next candidate starts clean.
      // If restoring fails this throws and aborts the run: later results would be untrustworthy.
      restoreBaseline();
    }

    if (outcome === 'passed') {
      console.log(`✅ React ${version} passed the full test & coverage suite.`);
      passedVersions.push(version);
      updatedReadme = insertVerifiedRow(updatedReadme, version, todayText);
      closeIssuesFor(version, runUrl);
    } else if (outcome === 'failed') {
      console.log(`::error::❌ React ${version} failed the compatibility suite.`);
      failedVersions.push(version);
      openIssueFor(version, runUrl);
    }
  }

  if (updatedReadme !== originalReadme) {
    writeFileSync(readmePath, updatedReadme);
    const baseBranch = process.env.GITHUB_REF_NAME ?? 'main';
    if (pushReadmeForReview()) {
      askForReadmeMerge(baseBranch, passedVersions, runUrl);
    }
  }

  console.log(`\nPassed: ${passedVersions.join(', ') || '(none)'}`);
  console.log(`Failed: ${failedVersions.join(', ') || '(none)'}`);
}

// Run only when executed directly (`node react-compatibility.mjs`), not when imported by tests.
const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  main();
}
