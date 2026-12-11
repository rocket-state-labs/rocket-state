/**
 * The test step: tests the releases of the chosen lines that are not verified yet, newest
 * first, and appends each result to the results file as it finishes. It holds no token and
 * writes nothing but that file; the report step reads it.
 *
 *   node .github/scripts/compatibility/test-releases.ts --watchdog adapters
 *     [--line jotai,recoil] [--cap 5] [--results compatibility-results.jsonl]
 *     [--stop-after-minutes 200] [--no-container]
 *
 * Each release is installed and tested in containers of its own (`container.ts`): the commit
 * `HEAD` is what is tested, and only this process, outside them, writes the results. With
 * `--no-container` the releases are installed into this working tree and their code runs on this
 * machine, as the person who started it; that is refused while package.json or pnpm-lock.yaml
 * differ from `HEAD`.
 *
 * Run again with the same results file, it skips every release that file already has a result
 * for (a release that could not be installed is tried again), so a long run can be stopped
 * with Ctrl-C and resumed.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import {
  hasFlag,
  MAX_CAP,
  parseCount,
  parseWatchdog,
  readOption,
  selectLines,
} from './arguments.ts';
import {
  assertPackageFilesMatchHead,
  backUpPackageFiles,
  restorePackageFiles,
  testCandidate,
} from './candidate.ts';
import { run } from './commands.ts';
import {
  assertDockerIsAvailable,
  endContainerSession,
  startContainerSession,
  testCandidateInContainer,
} from './container.ts';
import { LINES, type Line } from './lines.ts';
import { listPublishedVersionsForLines } from './registry.ts';
import { REPOSITORY_FOLDER, resolveResultsPath } from './repository.ts';
import { formatResult, parseResultsText, type CandidateResult, type Outcome } from './results.ts';
import { planRun } from './selection.ts';
import { parseVerifiedData, VERIFIED_DATA_PATH, verifiedVersionsOf } from './verified-data.ts';

/** Where each candidate is installed and tested, and how that place is put back. */
interface Tester {
  test(line: Line, version: string): Outcome | 'interrupted';
  end(): void;
}

/** The releases a results file already settled: a pass or a failure, not a skip. */
function settledVersions(earlierResults: readonly CandidateResult[], lineId: string): Set<string> {
  return new Set(
    earlierResults
      .filter((result) => result.lineId === lineId && result.outcome !== 'skipped')
      .map((result) => result.version),
  );
}

function planCandidates(
  lines: readonly Line[],
  cap: number,
  resultsPath: string,
): Array<{ line: Line; version: string }> {
  const verified = parseVerifiedData(readFileSync(VERIFIED_DATA_PATH, 'utf8'), LINES);
  const earlierResults = existsSync(resultsPath)
    ? parseResultsText(readFileSync(resultsPath, 'utf8')).results
    : [];
  const plan = planRun({
    lines,
    published: listPublishedVersionsForLines(lines),
    verifiedOf: (lineId) => verifiedVersionsOf(verified, lineId),
    alreadyTestedOf: (lineId) => settledVersions(earlierResults, lineId),
    cap,
  });
  return lines.flatMap((line) => {
    const versions = plan.get(line.id) ?? [];
    console.log(`${line.label}: ${versions.length === 0 ? '(nothing new)' : versions.join(', ')}`);
    return versions.map((version) => ({ line, version }));
  });
}

function startContainerTester(): Tester {
  const session = startContainerSession();
  console.log(`\nTesting commit ${session.commit} in containers, each release in its own.`);
  return {
    test: (line, version) => testCandidateInContainer(session, line, version),
    end: () => endContainerSession(session),
  };
}

function startDirectTester(): Tester {
  console.warn(
    '\n--no-container: each release is installed here and its code runs on this machine, as ' +
      'you, with your files and credentials.',
  );
  // From the locked dependencies, whatever node_modules holds.
  run('pnpm', ['install', '--frozen-lockfile']);
  const backupFolder = backUpPackageFiles();
  console.log(`\npackage.json and pnpm-lock.yaml are kept in ${backupFolder} during the run.`);
  return {
    test(line, version) {
      try {
        return testCandidate(line, version);
      } finally {
        // Always, so the next candidate starts from the locked dependencies. If this fails the
        // run stops: a result after it would not be worth recording.
        restorePackageFiles(backupFolder);
      }
    },
    end() {},
  };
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
  const inContainers = !hasFlag(argv, 'no-container');
  if (inContainers) {
    assertDockerIsAvailable();
  } else {
    assertPackageFilesMatchHead();
  }
  // The file exists even when nothing is tested, so the workflow always has one to upload.
  appendFileSync(resultsPath, '');

  console.log(`Testing at most ${cap} release(s) of each line, newest first:`);
  const plan = planCandidates(lines, cap, resultsPath);
  if (plan.length === 0) {
    return;
  }

  // Ctrl-C reaches the command that is running as well; this process waits for it to end,
  // puts things back, and stops before the next candidate.
  let stopRequested = false;
  process.on('SIGINT', () => {
    stopRequested = true;
  });
  const tester = inContainers ? startContainerTester() : startDirectTester();
  const startedAt = Date.now();
  const counts = { passed: 0, failed: 0, skipped: 0 };

  try {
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
      const outcome = tester.test(line, version);
      // A Ctrl-C during the candidate stopped its commands: what they reported is no result.
      await yieldToSignals();
      if (outcome === 'interrupted' || stopRequested) {
        stopRequested = true;
        continue;
      }
      appendFileSync(resultsPath, formatResult({ lineId: line.id, version, outcome }));
      counts[outcome] += 1;
      console.log(`${line.label} ${version}: ${outcome}`);
    }
  } finally {
    tester.end();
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
