/**
 * Tests each candidate in containers of its own, so that its code never runs on the machine:
 * not beside the runner's processes, its credentials (the job's token, the Actions runtime
 * token that writes caches), `sudo`, nor a person's home folder.
 *
 * Once per run, the repository at `HEAD` (`git archive`, so no `.git` and nothing uncommitted)
 * goes into a baseline volume, and its locked dependencies are installed there. Then, per
 * candidate, in a fresh volume:
 *
 *   1. copy:    the baseline is copied in                      (no network)
 *   2. install: `pnpm add --ignore-scripts` of the candidate    (network; no code of it runs)
 *   3. test:    the line's tests                              (no network)
 *
 * and the volume is deleted. This machine reads nothing back from a volume: only the exit
 * status of each container decides the outcome, and only this process writes the results file.
 * A candidate's code runs in step 3 alone, and can only change its own volume.
 *
 * Every container and volume carries the label `rocket-state-compatibility`. A run killed with
 * SIGKILL leaves its volumes behind; this removes them:
 *   docker volume prune --all --filter label=rocket-state-compatibility
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { capture } from './commands.ts';
import {
  buildArguments,
  CONTAINER_LABEL,
  imageDefinition,
  imageTag,
  readPnpmVersion,
  runArguments,
  type ContainerRun,
} from './container-arguments.ts';
import {
  baselineRuns,
  candidateRuns,
  readInstallEnd,
  readTestEnd,
  succeeded,
  type ContainerEnd,
} from './container-steps.ts';
import type { Line } from './lines.ts';
import type { Outcome } from './results.ts';
import { isVersion } from './versions.ts';

const INSTALL_TIMEOUT_MS = 20 * 60_000;
const TEST_TIMEOUT_MS = 60 * 60_000;

export interface ContainerSession {
  image: string;
  baselineVolume: string;
  /** The commit whose files are tested. */
  commit: string;
}

function newName(suffix: string): string {
  return `${CONTAINER_LABEL}-${randomBytes(6).toString('hex')}-${suffix}`;
}

function runContainer(containerRun: ContainerRun, timeoutMs: number, input?: Buffer): ContainerEnd {
  try {
    execFileSync('docker', runArguments(containerRun), {
      stdio: [input === undefined ? 'ignore' : 'pipe', 'inherit', 'inherit'],
      input,
      shell: false,
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { status: 0 };
  } catch (error) {
    const { signal, status } = error as { signal?: unknown; status?: unknown };
    if (signal === 'SIGINT') {
      return { stopped: 'interrupted' };
    }
    if (typeof status === 'number') {
      return { status };
    }
    // Killed by the time limit: the container itself goes on until it is removed.
    removeContainer(containerRun.name);
    return { stopped: 'timed out' };
  }
}

function removeContainer(name: string): void {
  try {
    capture('docker', ['rm', '--force', name]);
  } catch {
    // Gone already (`--rm`).
  }
}

function createVolume(suffix: string): string {
  const volume = newName(suffix);
  capture('docker', ['volume', 'create', '--label', CONTAINER_LABEL, volume]);
  return volume;
}

function removeVolume(volume: string): void {
  try {
    capture('docker', ['volume', 'rm', '--force', volume]);
  } catch (error) {
    console.error(`Could not remove the volume ${volume}:`, error);
  }
}

/** Builds the image, puts the repository at HEAD in a volume and installs what it locks. */
export function startContainerSession(): ContainerSession {
  const packageManager: unknown = JSON.parse(readFileSync('package.json', 'utf8')).packageManager;
  const pnpmVersion = readPnpmVersion(packageManager);
  execFileSync('docker', buildArguments(pnpmVersion), {
    input: imageDefinition(),
    stdio: ['pipe', 'inherit', 'inherit'],
    shell: false,
  });
  const image = imageTag(pnpmVersion);
  const commit = capture('git', ['rev-parse', 'HEAD']).trim();
  const baselineVolume = createVolume('baseline');
  const session = { image, baselineVolume, commit };
  try {
    const archive = execFileSync('git', ['archive', '--format=tar', '--prefix=repo/', commit], {
      maxBuffer: 512 * 1024 * 1024,
      shell: false,
    });
    const runs = baselineRuns(image, baselineVolume, newName);
    const unpacked = runContainer(runs.unpack, INSTALL_TIMEOUT_MS, archive);
    // (The install is not tried when the unpacking failed: its end is the unpacking's.)
    const installed = succeeded(unpacked)
      ? runContainer(runs.install, INSTALL_TIMEOUT_MS)
      : unpacked;
    if (!succeeded(installed)) {
      throw new Error('The baseline could not be prepared in its container');
    }
  } catch (error) {
    endContainerSession(session);
    throw error;
  }
  return session;
}

export function endContainerSession(session: ContainerSession): void {
  removeVolume(session.baselineVolume);
}

/**
 * 'passed' or 'failed' by the exit status of the tests' container; 'skipped' when the release
 * could not be installed; 'interrupted' when Ctrl-C stopped it, which is no result at all.
 */
export function testCandidateInContainer(
  session: ContainerSession,
  line: Line,
  version: string,
): Outcome | 'interrupted' {
  if (!isVersion(version) || !line.versionPattern.test(version)) {
    throw new Error(`Refusing to install ${line.id} ${JSON.stringify(version)}`);
  }
  const candidateVolume = createVolume('candidate');
  const runs = candidateRuns({
    image: session.image,
    baselineVolume: session.baselineVolume,
    candidateVolume,
    line,
    version,
    nameOf: newName,
  });
  try {
    const copied = runContainer(runs.copy, INSTALL_TIMEOUT_MS);
    if ('stopped' in copied) {
      return copied.stopped === 'interrupted' ? 'interrupted' : 'skipped';
    }
    if (!succeeded(copied)) {
      throw new Error('The baseline could not be copied into a fresh volume');
    }
    const installed = readInstallEnd(runContainer(runs.install, INSTALL_TIMEOUT_MS));
    if (installed !== 'installed') {
      return installed;
    }
    return readTestEnd(runContainer(runs.test, TEST_TIMEOUT_MS));
  } finally {
    removeVolume(candidateVolume);
  }
}

/** Whether Docker answers: checked before anything is planned, to fail with a clear message. */
export function assertDockerIsAvailable(): void {
  try {
    capture('docker', ['info', '--format', '{{.ServerVersion}}']);
  } catch {
    throw new Error(
      'Docker is not running. Start it, or pass --no-container to run the releases on this ' +
        "machine, with this machine's credentials (CONTRIBUTING.md).",
    );
  }
}
