/**
 * Installs one pinned version of a line and runs that line's tests: the `adapters (...)` jobs
 * of `ci.yml` and `pnpm gates -- --matrix` both run this, so they install and test exactly as
 * the daily check does.
 *
 *   node .github/scripts/compatibility/run-pinned.ts --line jotai --version 3.0.2 [--no-restore]
 *
 * Only a version in the line's `pinned` list is accepted. `package.json`, `pnpm-lock.yaml` and
 * node_modules are put back afterwards unless `--no-restore` is given (a CI runner is thrown
 * away anyway). Exits with 1 when the release could not be installed or a test failed.
 */
import { hasFlag, readOption } from './arguments.ts';
import { backUpPackageFiles, restorePackageFiles, testCandidate } from './candidate.ts';
import { findLine } from './lines.ts';
import { REPOSITORY_FOLDER } from './repository.ts';

export function runPinned(argv: readonly string[]): number {
  process.chdir(REPOSITORY_FOLDER);
  const lineOption = readOption(argv, 'line');
  const line = findLine(lineOption);
  if (line === null) {
    throw new Error(`Unknown line ${JSON.stringify(lineOption)}`);
  }
  const version = readOption(argv, 'version');
  if (version === undefined || !line.pinned.includes(version)) {
    throw new Error(
      `${JSON.stringify(version)} is not a pinned version of ${line.id} (${line.pinned.join(', ')})`,
    );
  }
  const backupFolder = hasFlag(argv, 'no-restore') ? null : backUpPackageFiles();
  let outcome;
  try {
    outcome = testCandidate(line, version);
  } finally {
    if (backupFolder !== null) {
      restorePackageFiles(backupFolder);
    }
  }
  console.log(`${line.label} ${version}: ${outcome}`);
  return outcome === 'passed' ? 0 : 1;
}

if (import.meta.main) {
  try {
    process.exitCode = runPinned(process.argv.slice(2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
