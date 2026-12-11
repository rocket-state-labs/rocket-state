/**
 * The install step of a candidate, run INSIDE its container (`container.ts`), never on the
 * runner: installs one release with install scripts switched off and checks that node_modules
 * holds exactly it. Exits with 0 when it does, and with `NOT_INSTALLED_EXIT_CODE` when not.
 *
 *   node .github/scripts/compatibility/install-candidate.ts --line jotai --version 3.1.0
 *
 * No code of the release runs here, so the container's exit status can be believed.
 */
import { readOption } from './arguments.ts';
import { installCandidate } from './candidate.ts';
import { NOT_INSTALLED_EXIT_CODE } from './container-arguments.ts';
import { findLine } from './lines.ts';

export function installInContainer(argv: readonly string[]): number {
  const lineOption = readOption(argv, 'line');
  const line = findLine(lineOption);
  if (line === null) {
    throw new Error(`Unknown line ${JSON.stringify(lineOption)}`);
  }
  // installCandidate refuses a version that is not one of the line's.
  const outcome = installCandidate(line, readOption(argv, 'version') ?? '');
  return outcome === 'installed' ? 0 : NOT_INSTALLED_EXIT_CODE;
}

if (import.meta.main) {
  try {
    process.exitCode = installInContainer(process.argv.slice(2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
