/**
 * The report step of a daily check, in its own job: it never installs a release and never
 * runs the repository's tests, so the code of a release never runs beside the token it holds.
 *
 *   node .github/scripts/compatibility/report-results.ts --watchdog adapters
 *     [--line all] [--cap 5] --results-folder <folder>
 *
 * Run on a checkout of the commit the releases were tested on, with the same `--line` and
 * `--cap` the test step was given. It computes the run's plan again and reads one results file
 * per line, `<folder>/compatibility-results-<line>/compatibility-results.jsonl`, uploaded by
 * that line's own job; an entry for another line, or for a release outside the plan, is
 * ignored (`results.ts`). Then the passes are recorded in `compatibility/verified.json` and
 * README.md, committed alone on top of the tested commit to the watchdog's review branch, and
 * proposed in a pull request against `main`, whose checks this step starts; each pass closes its
 * failure issue, and each failure gets one unless one is open, up to a limit per run.
 */
import { join, resolve } from 'node:path';
import { MAX_CAP, parseCount, parseWatchdog, readOption, selectLines } from './arguments.ts';
import { capture } from './commands.ts';
import {
  closeFailureIssues,
  currentRunUrl,
  hasOpenFailureIssue,
  openFailureIssue,
  openOrUpdatePullRequest,
  planInputsChangedOnMain,
  pushReviewBranch,
  readReviewBranch,
  startChecksOnReviewBranch,
  writeSummaryIssue,
} from './github.ts';
import { planFailureIssues } from './issues.ts';
import { pullRequestBody, summaryIssueBody, summaryIssueTitle } from './messages.ts';
import {
  computeRecord,
  printRecordSummary,
  readVerifiedData,
  writeRecord,
  type RecordFilesRequest,
} from './record-files.ts';
import { listPublishedVersionsForLines } from './registry.ts';
import { REPOSITORY_FOLDER } from './repository.ts';
import { RESULTS_FILE_NAME, resultsArtifactName } from './results.ts';
import { datesToKeep, decideReviewBranch, filesOutsideRecord } from './review-branch.ts';
import { planRun } from './selection.ts';
import { formatDate, verifiedVersionsOf } from './verified-data.ts';
import type { Watchdog } from './watchdogs.ts';

/** Records the passes on the review branch, unless it holds them already or `main` moved. */
function recordOnReviewBranch(
  watchdog: Watchdog,
  request: RecordFilesRequest,
  testedCommit: string,
  runUrl: string,
): void {
  const changedOnMain = planInputsChangedOnMain(watchdog, testedCommit);
  if (changedOnMain.length > 0) {
    console.log(
      '::warning::main changed what decides the plan or holds the record since the tested ' +
        `commit (${JSON.stringify(changedOnMain)}): nothing is recorded; the next run tests again.`,
    );
    return;
  }
  const branch = readReviewBranch(watchdog);
  const branchIsRecordOnly =
    branch !== null && filesOutsideRecord(branch.changedFiles).length === 0;
  const earlierDates =
    branchIsRecordOnly && branch.data !== null ? datesToKeep(branch.data, request.date) : undefined;
  const outcome = computeRecord({ ...request, earlierDates });
  const action = decideReviewBranch(branch, outcome.data);
  const body = pullRequestBody(watchdog, outcome.passes, runUrl, testedCommit);
  if (action === 'nothing') {
    console.log(`${watchdog.reviewBranch} records these releases already: nothing is pushed.`);
    return;
  }
  if (action === 'open pull request') {
    console.log(
      `${watchdog.reviewBranch} records these releases already: opening its pull request.`,
    );
    openOrUpdatePullRequest(watchdog, body);
    return;
  }
  writeRecord(outcome);
  pushReviewBranch(watchdog, testedCommit);
  openOrUpdatePullRequest(watchdog, body);
  startChecksOnReviewBranch(watchdog);
}

export function reportResults(argv: readonly string[]): void {
  const folderOption = readOption(argv, 'results-folder');
  if (folderOption === undefined || folderOption === '') {
    throw new Error('--results-folder is required');
  }
  const resultsFolder = resolve(folderOption);
  process.chdir(REPOSITORY_FOLDER);
  const watchdog = parseWatchdog(readOption(argv, 'watchdog'));
  if (watchdog === null) {
    throw new Error('--watchdog is required: react or adapters');
  }
  const lines = selectLines(readOption(argv, 'line'), watchdog);
  const cap = parseCount(readOption(argv, 'cap'), watchdog.defaultCap, MAX_CAP, 'cap');
  const runUrl = currentRunUrl();
  const testedCommit = capture('git', ['rev-parse', 'HEAD']).trim();

  // The plan the test step was given, from the same commit, lines and cap.
  const verified = readVerifiedData();
  const published = listPublishedVersionsForLines(lines);
  const plan = planRun({
    lines,
    published,
    verifiedOf: (lineId) => verifiedVersionsOf(verified, lineId),
    cap,
  });
  const request: RecordFilesRequest = {
    files: lines.map((line) => ({
      path: join(resultsFolder, resultsArtifactName(line.id), RESULTS_FILE_NAME),
      lines: [line],
    })),
    published,
    plan,
    date: formatDate(new Date()),
  };
  const outcome = computeRecord(request);
  printRecordSummary(outcome);

  // Each step is tried even if one before it failed (a missing label, a setting not switched
  // on yet), and the run fails at the end if any did.
  const failedSteps: string[] = [];
  const attempt = (description: string, step: () => void): void => {
    try {
      step();
    } catch (error) {
      console.error(error);
      failedSteps.push(description);
    }
  };
  if (outcome.passes.length > 0) {
    attempt('record the passes on the review branch and open its pull request', () =>
      recordOnReviewBranch(watchdog, request, testedCommit, runUrl),
    );
  } else {
    console.log('Nothing passed that was not verified already: no pull request.');
  }
  for (const pass of outcome.passes) {
    attempt(`close the issues of ${pass.line.id} ${pass.version}`, () =>
      closeFailureIssues(pass.line, pass.version, runUrl),
    );
  }
  const issues = planFailureIssues(outcome.failures, (failure) => {
    try {
      return hasOpenFailureIssue(failure.line, failure.version);
    } catch (error) {
      // GitHub could not be asked: opening an issue would most likely fail too.
      console.error(error);
      failedSteps.push(`look for the issue of ${failure.line.id} ${failure.version}`);
      return true;
    }
  });
  for (const failure of issues.open) {
    attempt(`open the issue of ${failure.line.id} ${failure.version}`, () =>
      openFailureIssue(watchdog, failure.line, failure.version, runUrl),
    );
  }
  if (issues.overflow.length > 0) {
    attempt('list the other failures in one issue', () =>
      writeSummaryIssue(
        watchdog,
        summaryIssueTitle(watchdog),
        summaryIssueBody(issues.overflow, runUrl),
      ),
    );
  }
  if (failedSteps.length > 0) {
    throw new Error(`These steps failed: ${failedSteps.join('; ')}`);
  }
}

if (import.meta.main) {
  try {
    reportResults(process.argv.slice(2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
