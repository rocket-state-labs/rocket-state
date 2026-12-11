/**
 * Reads results files, the data file and README.md, records the results (`record.ts`), and
 * writes the two files back when asked. Installs nothing and runs no test: the registry is the
 * only thing the callers ask, to check every version they are handed.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { LINES, type Line } from './lines.ts';
import { README_PATH } from './readme-blocks.ts';
import { recordResults, type RecordOutcome } from './record.ts';
import { MAX_RESULTS_FILE_BYTES } from './results.ts';
import type { PublishedVersions, RunPlan } from './selection.ts';
import { parseVerifiedData, VERIFIED_DATA_PATH, type VerifiedData } from './verified-data.ts';

export interface ResultsFile {
  path: string;
  /** The lines this file may speak for: an entry of any other line is ignored. */
  lines: readonly Line[];
}

export interface RecordFilesRequest {
  files: readonly ResultsFile[];
  published: PublishedVersions;
  date: string;
  plan?: RunPlan;
  earlierDates?: VerifiedData;
}

export function readVerifiedData(): VerifiedData {
  return parseVerifiedData(readFileSync(VERIFIED_DATA_PATH, 'utf8'), LINES);
}

/** A missing file is no results (its job failed before it uploaded one); a huge one is refused. */
function readResultsText(path: string): string {
  if (!existsSync(path)) {
    console.log(`No results file at ${path}: nothing of its lines is recorded.`);
    return '';
  }
  if (statSync(path).size > MAX_RESULTS_FILE_BYTES) {
    console.log(`${path} is larger than any honest results file: all of it is ignored.`);
    return '';
  }
  return readFileSync(path, 'utf8');
}

/** The new record, computed and not written. */
export function computeRecord(request: RecordFilesRequest): RecordOutcome {
  return recordResults({
    sources: request.files.map((file) => ({
      text: readResultsText(file.path),
      lines: file.lines,
    })),
    readme: readFileSync(README_PATH, 'utf8'),
    verified: readVerifiedData(),
    allLines: LINES,
    published: request.published,
    plan: request.plan,
    date: request.date,
    earlierDates: request.earlierDates,
  });
}

export function writeRecord(outcome: RecordOutcome): void {
  writeFileSync(VERIFIED_DATA_PATH, outcome.dataText);
  writeFileSync(README_PATH, outcome.readme);
}

/** One line per result. Versions are validated; a dropped entry is printed quoted. */
export function printRecordSummary(outcome: RecordOutcome): void {
  for (const result of outcome.passes) {
    console.log(`passed  ${result.line.label} ${result.version}`);
  }
  for (const result of outcome.failures) {
    console.log(`failed  ${result.line.label} ${result.version}`);
  }
  for (const result of outcome.skipped) {
    console.log(`not installed, not recorded  ${result.line.label} ${result.version}`);
  }
  for (const reason of outcome.ignored) {
    console.log(`ignored  ${reason}`);
  }
  console.log(
    `${outcome.passes.length} recorded as verified, ${outcome.failures.length} failed, ` +
      `${outcome.ignored.length} ignored.`,
  );
}
