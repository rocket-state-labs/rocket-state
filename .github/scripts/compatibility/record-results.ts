/**
 * The local record command: writes the passes of a results file into
 * `compatibility/verified.json` and regenerates the README's tables. No git, no GitHub: the
 * files are left changed for a person to look at and commit.
 *
 *   node .github/scripts/compatibility/record-results.ts
 *     [--results compatibility-results.jsonl] [--line jotai,recoil] [--date 2026-12-10]
 *
 * `--date` is the day the releases were tested, when that was not today.
 */
import { parseWatchdog, readOption, selectLines } from './arguments.ts';
import { printRecordSummary, recordResultFiles } from './record-files.ts';
import { REPOSITORY_FOLDER, resolveResultsPath } from './repository.ts';
import { formatDate, isDate } from './verified-data.ts';

function readDate(dateOption: string | undefined): string {
  const today = formatDate(new Date());
  if (dateOption === undefined) {
    return today;
  }
  // Dates of this shape sort as text.
  if (!isDate(dateOption) || dateOption > today) {
    throw new Error(`--date must be a day no later than today, not ${JSON.stringify(dateOption)}`);
  }
  return dateOption;
}

export function recordResultsLocally(argv: readonly string[]): void {
  const resultsPath = resolveResultsPath(readOption(argv, 'results'));
  process.chdir(REPOSITORY_FOLDER);
  const lines = selectLines(readOption(argv, 'line'), parseWatchdog(readOption(argv, 'watchdog')));
  const outcome = recordResultFiles({
    lines,
    resultsPath,
    date: readDate(readOption(argv, 'date')),
  });
  printRecordSummary(outcome);
  console.log('compatibility/verified.json and README.md are written; nothing is committed.');
}

if (import.meta.main) {
  try {
    recordResultsLocally(process.argv.slice(2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
