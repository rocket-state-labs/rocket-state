/**
 * The test step: tests the releases of the chosen lines that are not verified yet, newest
 * first, and appends each result to the results file as it finishes. It holds no token and
 * writes nothing but that file; the report step reads it.
 *
 *   node .github/scripts/compatibility/test-releases.ts --watchdog adapters
 *     [--line jotai,recoil] [--cap 5] [--results compatibility-results.jsonl]
 *     [--stop-after-minutes 200]
 *
 * Run again with the same results file, it skips every release that file already has a result
 * for (a release that could not be installed is tried again), so a long run can be stopped
 * with Ctrl-C and resumed.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { parseCount, parseWatchdog, readOption, selectLines } from './arguments.ts';
import { backUpPackageFiles, restorePackageFiles, testCandidate } from './candidate.ts';
import { LINES, type Line } from './lines.ts';
import { listPublishedVersionsForLines } from './registry.ts';
import { REPOSITORY_FOLDER, resolveResultsPath } from './repository.ts';
import { formatResult, parseResultsText, type CandidateResult } from './results.ts';
import { selectCandidates } from './selection.ts';
import { parseVerifiedData, VERIFIED_DATA_PATH, verifiedVersionsOf } from './verified-data.ts';

const MAX_CAP = 10_000;

interface Candidate {
  line: Line;
  version: string;
}

/** The releases a results file already settled: a pass or a failure, not a skip. */
function settledVersions(earlierResults: readonly CandidateResult[], lineId: string): Set<string> {
  return new Set(
    earlierResults
      .filter((result) => result.lineId === lineId && result.outcome !== 'skipped')
      .map((result) => result.version),
  );
}

function planCandidates(lines: readonly Line[], cap: number, resultsPath: string): Candidate[] {
  const verified = parseVerifiedData(readFileSync(VERIFIED_DATA_PATH, 'utf8'), LINES);
  const earlierResults = existsSync(resultsPath)
    ? parseResultsText(readFileSync(resultsPath, 'utf8')).results
    : [];
  const published = listPublishedVersionsForLines(lines);
  const plan: Candidate[] = [];
  for (const line of lines) {
    const versions = selectCandidates({
      line,
      published,
      verified: verifiedVersionsOf(verified, line.id),
      alreadyTested: settledVersions(earlierResults, line.id),
      limit: cap,
    });
    console.log(`${line.label}: ${versions.length === 0 ? '(nothing new)' : versions.join(', ')}`);
    plan.push(...versions.map((version) => ({ line, version })));
  }
  return plan;
}

/** Lets a pending Ctrl-C reach its handler: every command here blocks the event loop. */
function yieldToSignals(): Promise<void> {
  return new Promise((resolveYield) => setImmediate(resolveYield));
}

export async function testReleases(argv: readonly string[]): Promise<void> {
  // Read before the move to the repository folder: a relative path is the caller's.
  const resultsPath = resolveResultsPath(readOption(argv, 'results'));
  process.chdir(REPOSITORY_FOLDER);
  const watchdog = parseWatchdog(readOption(argv, 'watchdog'));
  const lines = selectLines(readOption(argv, 'line'), watchdog);
  const cap = parseCount(readOption(argv, 'cap'), watchdog?.defaultCap ?? 15, MAX_CAP, 'cap');
  const stopAfterMinutes = parseCount(
    readOption(argv, 'stop-after-minutes'),
    Number.POSITIVE_INFINITY,
    MAX_CAP,
    'stop-after-minutes',
  );
  // The file exists even when nothing is tested, so the workflow always has one to upload.
  appendFileSync(resultsPath, '');

  console.log(`Testing at most ${cap} release(s) of each line, newest first:`);
  const plan = planCandidates(lines, cap, resultsPath);
  if (plan.length === 0) {
    return;
  }

  // Ctrl-C reaches the command that is running as well; this process waits for it to end,
  // puts the package files back, and stops before the next candidate.
  let stopRequested = false;
  process.on('SIGINT', () => {
    stopRequested = true;
  });
  const backupFolder = backUpPackageFiles();
  console.log(`\npackage.json and pnpm-lock.yaml are kept in ${backupFolder} during the run.`);
  const startedAt = Date.now();
  const counts = { passed: 0, failed: 0, skipped: 0 };

  for (const { line, version } of plan) {
    await yieldToSignals();
    if (stopRequested) {
      console.log('Stopped by Ctrl-C. Run the same command again to resume.');
      break;
    }
    if ((Date.now() - startedAt) / 60_000 > stopAfterMinutes) {
      console.log(`Stopping after ${stopAfterMinutes} minutes; the rest wait for the next run.`);
      break;
    }
    console.log(`\n=== ${line.label} ${version} ===`);
    let outcome;
    try {
      outcome = testCandidate(line, version);
    } finally {
      // Always, so the next candidate starts from the locked dependencies. If this fails the
      // run stops: a result after it would not be worth recording.
      restorePackageFiles(backupFolder);
    }
    if (outcome === 'interrupted') {
      stopRequested = true;
      continue;
    }
    appendFileSync(resultsPath, formatResult({ lineId: line.id, version, outcome }));
    counts[outcome] += 1;
    console.log(`${line.label} ${version}: ${outcome}`);
  }
  console.log(
    `\n${counts.passed} passed, ${counts.failed} failed, ${counts.skipped} could not be ` +
      `installed. Results: ${resultsPath}`,
  );
}

if (import.meta.main) {
  testReleases(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
