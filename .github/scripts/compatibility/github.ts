/**
 * The report step's work on GitHub, with `git` and `gh` and the job's own token: issues, the
 * review branch, its pull request, and the checks of that branch. Nothing here pushes to
 * `main`, merges, approves, or turns on auto-merge.
 */
import { capture, run } from './commands.ts';
import type { Line } from './lines.ts';
import { failureIssueBody, failureIssueTitle, passComment } from './messages.ts';
import type { Watchdog } from './watchdogs.ts';

const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';

export function currentRunUrl(): string {
  const serverUrl = process.env.GITHUB_SERVER_URL ?? 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  if (repository === undefined || runId === undefined) {
    return '(a local run)';
  }
  return `${serverUrl}/${repository}/actions/runs/${runId}`;
}

/** The open issues with exactly this title (GitHub's search also matches similar titles). */
function openIssueNumbers(title: string): number[] {
  const issues = JSON.parse(
    capture('gh', [
      'issue',
      'list',
      '--state',
      'open',
      '--search',
      `"${title}" in:title`,
      '--json',
      'number,title',
      '--limit',
      '100',
    ]),
  ) as Array<{ number: number; title: string }>;
  return issues.filter((issue) => issue.title === title).map((issue) => issue.number);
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

export function openFailureIssue(
  watchdog: Watchdog,
  line: Line,
  version: string,
  runUrl: string,
): void {
  const title = failureIssueTitle(line, version);
  if (openIssueNumbers(title).length > 0) {
    console.log(`An issue "${title}" is open already.`);
    return;
  }
  createWithLabels(
    ['issue', 'create', '--title', title, '--body', failureIssueBody(line, version, runUrl)],
    watchdog.labels,
  );
}

/**
 * Commits the given files on top of the checked-out `main` and force-pushes that one commit to
 * the review branch, which therefore holds `main` plus this run's record and nothing older.
 */
export function pushReviewBranch(watchdog: Watchdog, files: readonly string[]): void {
  run('git', ['add', '--', ...files]);
  run('git', [
    '-c',
    `user.name=${BOT_NAME}`,
    '-c',
    `user.email=${BOT_EMAIL}`,
    'commit',
    '-m',
    watchdog.pullRequestTitle,
  ]);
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
