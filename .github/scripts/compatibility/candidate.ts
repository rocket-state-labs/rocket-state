/**
 * Installs one release of a line on top of the locked dependencies, runs the line's tests, and
 * puts the dependencies back, so that no candidate ever runs beside another one.
 *
 * Install scripts are switched off (`--ignore-scripts`): the code of a release runs in its
 * tests and nowhere else. `package.json` and `pnpm-lock.yaml` are copied aside before the
 * first candidate and copied back after each one, so a local run leaves a person's working
 * tree as it found it.
 *
 * This runs on the machine it is started on: in the container of `container.ts` for the
 * daily checks (`installCandidate` alone, by `install-candidate.ts`), and directly for
 * `run-pinned.ts` and a local `test-releases.ts --no-container`, where a release's code runs
 * with that machine's credentials.
 */
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { capture, run, runForOutcome, wasInterrupted } from './commands.ts';
import { installSpecs, type Line } from './lines.ts';
import type { Outcome } from './results.ts';
import { isVersion } from './versions.ts';

const PACKAGE_FILES = ['package.json', 'pnpm-lock.yaml'];

/**
 * The package files changed from `HEAD`, as `git status` lists them. A run killed before it put
 * them back (SIGTERM, a crash) leaves a candidate installed, which the next run would otherwise
 * take as its baseline.
 */
export function packageFilesChangedFromHead(): string[] {
  return capture('git', ['status', '--porcelain', '--', ...PACKAGE_FILES])
    .split('\n')
    .filter((entry) => entry.trim() !== '');
}

/** Refuses to start from package files that are not `HEAD`'s, and says how to put them back. */
export function assertPackageFilesMatchHead(): void {
  const changed = packageFilesChangedFromHead();
  if (changed.length > 0) {
    throw new Error(
      `package.json or pnpm-lock.yaml differ from HEAD (${changed.map((entry) => entry.trim()).join(', ')}), ` +
        'perhaps left by a run that was killed. Put them back with\n' +
        '  git checkout HEAD -- package.json pnpm-lock.yaml && pnpm install --frozen-lockfile\n' +
        'or commit what you meant to change, and run again.',
    );
  }
}

/** Copies the package files aside; returns the folder they are in. */
export function backUpPackageFiles(): string {
  const backupFolder = mkdtempSync(join(tmpdir(), 'rocket-state-compatibility-'));
  for (const fileName of PACKAGE_FILES) {
    copyFileSync(fileName, join(backupFolder, fileName));
  }
  return backupFolder;
}

/** Puts the package files back and installs exactly what they lock. Throws if that fails. */
export function restorePackageFiles(backupFolder: string): void {
  for (const fileName of PACKAGE_FILES) {
    copyFileSync(join(backupFolder, fileName), fileName);
  }
  run('pnpm', ['install', '--frozen-lockfile']);
}

/** The version installed in node_modules under a name, or null. */
function readInstalledVersion(installAs: string): { name: unknown; version: unknown } | null {
  try {
    const manifest: unknown = JSON.parse(
      readFileSync(join('node_modules', installAs, 'package.json'), 'utf8'),
    );
    return manifest as { name: unknown; version: unknown };
  } catch {
    return null;
  }
}

/** True when every package of the line is installed at exactly this version. */
export function isInstalled(line: Line, version: string): boolean {
  return line.installs.every((install) => {
    const installed = readInstalledVersion(install.installAs);
    return installed?.name === install.packageName && installed.version === version;
  });
}

export function installCandidate(line: Line, version: string): 'installed' | 'not installed' {
  if (!isVersion(version) || !line.versionPattern.test(version)) {
    throw new Error(`Refusing to install ${line.id} ${JSON.stringify(version)}`);
  }
  try {
    run('pnpm', ['add', '-D', '--ignore-scripts', ...installSpecs(line, version)]);
  } catch (error) {
    if (wasInterrupted(error)) {
      throw error;
    }
    return 'not installed';
  }
  // A registry or resolution surprise must not be recorded as this release's result.
  return isInstalled(line, version) ? 'installed' : 'not installed';
}

/**
 * 'passed' or 'failed' by the tests; 'skipped' when the release could not be installed (a
 * registry hiccup: it is tried again next time); 'interrupted' when Ctrl-C stopped it, which
 * is no result at all.
 */
export function testCandidate(line: Line, version: string): Outcome | 'interrupted' {
  try {
    if (installCandidate(line, version) === 'not installed') {
      return 'skipped';
    }
  } catch (error) {
    if (wasInterrupted(error)) {
      return 'interrupted';
    }
    throw error;
  }
  const [command, ...args] = line.testCommand;
  return runForOutcome(command, args);
}
