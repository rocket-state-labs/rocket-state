/**
 * What the report step writes on GitHub: the failure issues, the comment that closes one, and
 * the pull request's body. Every version in them has been validated (`results.ts`).
 */
import { MAX_NEW_FAILURE_ISSUES } from './issues.ts';
import type { Line } from './lines.ts';
import type { AcceptedResult } from './results.ts';
import { VERIFIED_DATA_PATH } from './verified-data.ts';
import type { Watchdog } from './watchdogs.ts';

/** Exact: the report step finds an open issue by this title before it opens another. */
export function failureIssueTitle(line: Line, version: string): string {
  return `Compatibility failure with ${line.name} ${version}`;
}

export function failureIssueBody(line: Line, version: string, runUrl: string): string {
  return [
    `The daily compatibility check installed ${line.label} \`${version}\` and its tests failed:`,
    '',
    `\`${line.testCommand.join(' ')}\``,
    '',
    `Run: ${runUrl}`,
    '',
    'The release is tested again every day, and this issue is closed when it passes. If it is ' +
      'not to be supported, add it to `excluded` in ' +
      '`.github/scripts/compatibility/supported-versions.ts` with the reason.',
  ].join('\n');
}

/** One issue per watchdog lists the failures of a run beyond the limit of issues it opens. */
export function summaryIssueTitle(watchdog: Watchdog): string {
  return `Compatibility failures not filed one by one (${watchdog.id})`;
}

export function summaryIssueBody(failures: readonly AcceptedResult[], runUrl: string): string {
  return [
    `The last daily check that failed more releases than it opens issues for (${MAX_NEW_FAILURE_ISSUES}) ` +
      'lists the others here; each is tested again every day:',
    '',
    ...failures.map(
      (failure) =>
        `- ${failure.line.label} \`${failure.version}\`: \`${failure.line.testCommand.join(' ')}\``,
    ),
    '',
    `Run: ${runUrl}`,
    '',
    'Each later run with more failures than that replaces this list. Close this issue once it is read.',
  ].join('\n');
}

export function passComment(line: Line, version: string, runUrl: string): string {
  return `${line.label} \`${version}\` passed its tests in ${runUrl}.`;
}

export function pullRequestBody(
  watchdog: Watchdog,
  passes: readonly AcceptedResult[],
  runUrl: string,
  testedCommit: string,
): string {
  const passLines = passes.map(
    (result) =>
      `- ${result.line.label} \`${result.version}\`: \`${result.line.testCommand.join(' ')}\``,
  );
  return [
    'The daily compatibility check installed each release below and its tests passed:',
    '',
    ...passLines,
    '',
    `This pull request records them in \`${VERIFIED_DATA_PATH}\` and in the README's ` +
      'tables, which are generated from it.',
    '',
    `Run: ${runUrl}`,
    '',
    `The branch is the commit the releases were tested on, \`${testedCommit}\`, plus one commit ` +
      'that changes those two files and nothing else (a check of `ci.yml`, `review branch`, ' +
      'fails otherwise).',
    '',
    '### The checks',
    '',
    'A pull request opened by a workflow does not start the `pull_request` workflows, so the ' +
      'same run started `ci.yml` on this branch (`workflow_dispatch`), and its checks report on ' +
      'the head commit. If they do not appear here, close this pull request and reopen it: that ' +
      'starts them.',
    '',
    `The branch \`${watchdog.reviewBranch}\` is replaced by the next run that records a ` +
      'release it does not hold yet, and that run updates this pull request; a run that would ' +
      'record the same releases leaves it, and your approval, alone.',
  ].join('\n');
}
