/**
 * The report step's work on GitHub, with `git` and `gh` and the job's own token: issues, the
 * review branch, its pull request, and the checks of that branch. Nothing here pushes to
 * `main`, merges, approves, or turns on auto-merge.
 */
import { capture, run } from './commands.ts';
import { ownIssueNumbers, type ListedIssue } from './issues.ts';
import { LINES, type Line } from './lines.ts';
import { failureIssueBody, failureIssueTitle, passComment } from './messages.ts';
import { filesOutsideRecord, RECORD_FILES, type ReviewBranchState } from './review-branch.ts';
import { parseVerifiedData, VERIFIED_DATA_PATH } from './verified-data.ts';
import type { Watchdog } from './watchdogs.ts';

const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';

/** What decides a run's plan and holds its record: a change to it on `main` voids the run. */
const PLAN_INPUTS = ['.github/scripts/compatibility', VERIFIED_DATA_PATH];

export function currentRunUrl(): string {
  const serverUrl = process.env.GITHUB_SERVER_URL ?? 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  if (repository === undefined || runId === undefined) {
    return '(a local run)';
  }
  return `${serverUrl}/${repository}/actions/runs/${runId}`;
}

/** The watchdog's own open issues with exactly this title (GitHub's search is looser). */
function openIssueNumbers(title: string): number[] {
  const issues = JSON.parse(
    capture('gh', [
      'issue',
      'list',
      '--state',
      'open',
      '--search',
      `"${title}" in:title author:app/github-actions`,
      '--json',
      'number,title,author',
      '--limit',
      '100',
    ]),
  ) as ListedIssue[];
  return ownIssueNumbers(issues, title);
}

export function closeFailureIssues(line: Line, version: string, runUrl: string): void {
  for (const issueNumber of openIssueNumbers(failureIssueTitle(line, version))) {
    run('gh', [
      'issue',
      'close',
      String(issueNumber),
      '--comment',
      passComment(line, version, runUrl),
    ]);
  }
}

/** Runs a `gh ... create` with the labels, and without them if that fails. */
function createWithLabels(args: readonly string[], labels: readonly string[]): void {
  try {
    run('gh', [...args, '--label', labels.join(',')]);
  } catch {
    // Most likely a label does not exist yet (SETUP_CHECKLIST.md). Unlabelled beats missing.
    console.log('Creating it with labels failed; creating it without them.');
    run('gh', args);
  }
}

export function hasOpenFailureIssue(line: Line, version: string): boolean {
  return openIssueNumbers(failureIssueTitle(line, version)).length > 0;
}

export function openFailureIssue(
  watchdog: Watchdog,
  line: Line,
  version: string,
  runUrl: string,
): void {
  createWithLabels(
    [
      'issue',
      'create',
      '--title',
      failureIssueTitle(line, version),
      '--body',
      failureIssueBody(line, version, runUrl),
    ],
    watchdog.labels,
  );
}

/** Replaces the body of the watchdog's own open summary issue, or opens one. */
export function writeSummaryIssue(watchdog: Watchdog, title: string, body: string): void {
  const [existing] = openIssueNumbers(title);
  if (existing !== undefined) {
    run('gh', ['issue', 'edit', String(existing), '--body', body]);
    return;
  }
  createWithLabels(['issue', 'create', '--title', title, '--body', body], watchdog.labels);
}

/** Brings `origin/main` and the review branch up to date; false when the branch does not exist. */
function fetchBranches(watchdog: Watchdog): boolean {
  run('git', ['fetch', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main']);
  try {
    run('git', [
      'fetch',
      '--no-tags',
      'origin',
      `+refs/heads/${watchdog.reviewBranch}:refs/remotes/origin/${watchdog.reviewBranch}`,
    ]);
    return true;
  } catch {
    return false;
  }
}

/** The files a commit range changes, NUL-separated so that no name is misread. */
function changedFiles(fromCommit: string, toCommit: string): string[] {
  return capture('git', ['diff', '--name-only', '-z', fromCommit, toCommit])
    .split('\0')
    .filter((file) => file !== '');
}

/** The files a branch changes since it left `main`. */
export function changedFilesSinceMain(branchRef: string): string[] {
  const base = capture('git', ['merge-base', 'origin/main', branchRef]).trim();
  return changedFiles(base, branchRef);
}

/**
 * The files that decide the plan or hold the record which `main` changed since the tested
 * commit. Any of them means this run's plan or record is not `main`'s any more.
 */
export function planInputsChangedOnMain(watchdog: Watchdog, testedCommit: string): string[] {
  fetchBranches(watchdog);
  return capture('git', [
    'diff',
    '--name-only',
    '-z',
    testedCommit,
    'origin/main',
    '--',
    ...PLAN_INPUTS,
  ])
    .split('\0')
    .filter((file) => file !== '');
}

/** The review branch as GitHub has it, or null when there is none. */
export function readReviewBranch(watchdog: Watchdog): ReviewBranchState | null {
  if (!fetchBranches(watchdog)) {
    return null;
  }
  const branchRef = `origin/${watchdog.reviewBranch}`;
  let data = null;
  try {
    data = parseVerifiedData(capture('git', ['show', `${branchRef}:${VERIFIED_DATA_PATH}`]), LINES);
  } catch (error) {
    console.log(`The branch's ${VERIFIED_DATA_PATH} could not be read:`, error);
  }
  return {
    changedFiles: changedFilesSinceMain(branchRef),
    data,
    hasOpenPullRequest: findReviewPullRequest(watchdog) !== null,
  };
}

/**
 * Commits the record on top of the tested commit, checks that the commit changes the record
 * alone, and force-pushes it to the review branch.
 */
export function pushReviewBranch(watchdog: Watchdog, testedCommit: string): void {
  run('git', ['add', '--', ...RECORD_FILES]);
  run('git', [
    '-c',
    `user.name=${BOT_NAME}`,
    '-c',
    `user.email=${BOT_EMAIL}`,
    'commit',
    '-m',
    watchdog.pullRequestTitle,
  ]);
  const outside = filesOutsideRecord(changedFiles(testedCommit, 'HEAD'));
  if (outside.length > 0) {
    throw new Error(`The record's commit changes more than the record: ${JSON.stringify(outside)}`);
  }
  run('git', ['push', '--force', 'origin', `HEAD:refs/heads/${watchdog.reviewBranch}`]);
}

/** The open pull request from the review branch of this repository (not a fork's), or null. */
function findReviewPullRequest(watchdog: Watchdog): number | null {
  const pullRequests = JSON.parse(
    capture('gh', [
      'pr',
      'list',
      '--state',
      'open',
      '--head',
      watchdog.reviewBranch,
      '--json',
      'number,isCrossRepository',
      '--limit',
      '20',
    ]),
  ) as Array<{ number: number; isCrossRepository: boolean }>;
  return pullRequests.find((pullRequest) => !pullRequest.isCrossRepository)?.number ?? null;
}

/** Opens the pull request against `main`, or updates the one that is open. */
export function openOrUpdatePullRequest(watchdog: Watchdog, body: string): void {
  const existingNumber = findReviewPullRequest(watchdog);
  if (existingNumber !== null) {
    run('gh', [
      'pr',
      'edit',
      String(existingNumber),
      '--title',
      watchdog.pullRequestTitle,
      '--body',
      body,
    ]);
    return;
  }
  createWithLabels(
    [
      'pr',
      'create',
      '--base',
      'main',
      '--head',
      watchdog.reviewBranch,
      '--title',
      watchdog.pullRequestTitle,
      '--body',
      body,
    ],
    watchdog.labels,
  );
}

/**
 * Starts `ci.yml` on the review branch. A pull request opened with the job's token starts no
 * `pull_request` workflow, but that token may start a `workflow_dispatch`, and the checks it
 * runs report on the branch's head commit, which is the pull request's.
 */
export function startChecksOnReviewBranch(watchdog: Watchdog): void {
  run('gh', ['workflow', 'run', 'ci.yml', '--ref', watchdog.reviewBranch]);
}
