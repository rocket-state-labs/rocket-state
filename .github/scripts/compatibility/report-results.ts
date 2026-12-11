/**
 * The report step of a daily check, in its own job: it never installs a release and never
 * runs the repository's tests, so the code of a release never runs beside the token it holds.
 *
 *   node .github/scripts/compatibility/report-results.ts --watchdog react --results <file>
 *
 * Run on a checkout of `main`. Every result is validated (`results.ts`) and anything else is
 * ignored. Then the passes are recorded in `compatibility/verified.json` and README.md,
 * committed alone on top of `main` to the watchdog's review branch, and proposed in a pull
 * request against `main`, whose checks this step starts; each pass closes its failure issue,
 * and each failure gets one unless one is open.
 */
import { parseWatchdog, readOption } from './arguments.ts';
import {
  closeFailureIssues,
  currentRunUrl,
  openFailureIssue,
  openOrUpdatePullRequest,
  pushReviewBranch,
  startChecksOnReviewBranch,
} from './github.ts';
import { linesOfWatchdog } from './lines.ts';
import { pullRequestBody } from './messages.ts';
import { printRecordSummary, README_PATH, recordResultFiles } from './record-files.ts';
import { REPOSITORY_FOLDER, resolveResultsPath } from './repository.ts';
import { formatDate, VERIFIED_DATA_PATH } from './verified-data.ts';

export function reportResults(argv: readonly string[]): void {
  const resultsPath = resolveResultsPath(readOption(argv, 'results'));
  process.chdir(REPOSITORY_FOLDER);
  const watchdog = parseWatchdog(readOption(argv, 'watchdog'));
  if (watchdog === null) {
    throw new Error('--watchdog is required: react or adapters');
  }
  const runUrl = currentRunUrl();
  // Only this watchdog's lines: a result of another line in the file is ignored.
  const outcome = recordResultFiles({
    lines: linesOfWatchdog(watchdog.id),
    resultsPath,
    date: formatDate(new Date()),
  });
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
    attempt('push the review branch and open its pull request', () => {
      pushReviewBranch(watchdog, [VERIFIED_DATA_PATH, README_PATH]);
      openOrUpdatePullRequest(watchdog, pullRequestBody(watchdog, outcome.passes, runUrl));
      startChecksOnReviewBranch(watchdog);
    });
  } else {
    console.log('Nothing passed that was not verified already: no pull request.');
  }
  for (const pass of outcome.passes) {
    attempt(`close the issues of ${pass.line.id} ${pass.version}`, () =>
      closeFailureIssues(pass.line, pass.version, runUrl),
    );
  }
  for (const failure of outcome.failures) {
    attempt(`open the issue of ${failure.line.id} ${failure.version}`, () =>
      openFailureIssue(watchdog, failure.line, failure.version, runUrl),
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
