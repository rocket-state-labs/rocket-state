/**
 * Reads a results file, the data file and README.md, records the results (`record.ts`) and
 * writes the two files back. Installs nothing and runs no test: the registry is the only
 * thing it asks, to check every version it is handed.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { LINES, type Line } from './lines.ts';
import { recordResults, type RecordOutcome } from './record.ts';
import { listPublishedVersionsForLines } from './registry.ts';
import { parseVerifiedData, VERIFIED_DATA_PATH } from './verified-data.ts';

export const README_PATH = 'README.md';

export interface RecordFilesRequest {
  lines: readonly Line[];
  resultsPath: string;
  date: string;
}

export function recordResultFiles(request: RecordFilesRequest): RecordOutcome {
  const resultsText = existsSync(request.resultsPath)
    ? readFileSync(request.resultsPath, 'utf8')
    : '';
  const outcome = recordResults({
    resultsText,
    readme: readFileSync(README_PATH, 'utf8'),
    verified: parseVerifiedData(readFileSync(VERIFIED_DATA_PATH, 'utf8'), LINES),
    lines: request.lines,
    allLines: LINES,
    published: listPublishedVersionsForLines(request.lines),
    date: request.date,
  });
  writeFileSync(VERIFIED_DATA_PATH, outcome.dataText);
  writeFileSync(README_PATH, outcome.readme);
  return outcome;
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
