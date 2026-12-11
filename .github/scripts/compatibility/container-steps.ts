/**
 * The containers of a run, step by step, and what each one's end means. Pure: `container.ts`
 * runs them. Only an exit status crosses back from a container; this is where it is read.
 *
 *   baseline  unpack   the repository at the tested commit, from `git archive`   no network
 *             install  `pnpm install --frozen-lockfile`                           network
 *   candidate copy     the baseline into the candidate's fresh volume             no network
 *             install  `pnpm add --ignore-scripts` of the release, then checked   network
 *             test     the line's tests: the only step that runs the release      no network
 */
import { REPOSITORY_IN_CONTAINER, WORK_FOLDER, type ContainerRun } from './container-arguments.ts';
import type { Line } from './lines.ts';
import type { Outcome } from './results.ts';

/** How one container ended: its exit status, or how this process stopped it. */
export type ContainerEnd = { status: number } | { stopped: 'interrupted' | 'timed out' };

export function succeeded(end: ContainerEnd): boolean {
  return 'status' in end && end.status === 0;
}

/** The two containers that make the baseline volume, the second after the first. */
export function baselineRuns(
  image: string,
  baselineVolume: string,
  nameOf: (step: string) => string,
): { unpack: ContainerRun; install: ContainerRun } {
  const mounts = [{ volume: baselineVolume, target: WORK_FOLDER, readOnly: false }];
  return {
    unpack: {
      name: nameOf('unpack'),
      image,
      mounts,
      network: 'none',
      workdir: WORK_FOLDER,
      command: ['tar', '--extract', '--file', '-', '--directory', WORK_FOLDER],
      readsInput: true,
    },
    install: {
      name: nameOf('baseline'),
      image,
      mounts,
      network: 'outbound',
      workdir: REPOSITORY_IN_CONTAINER,
      command: ['pnpm', 'install', '--frozen-lockfile'],
    },
  };
}

export interface CandidateRunsRequest {
  image: string;
  baselineVolume: string;
  candidateVolume: string;
  line: Line;
  version: string;
  nameOf: (step: string) => string;
}

/** The three containers of one candidate, each after the one before has succeeded. */
export function candidateRuns(request: CandidateRunsRequest): {
  copy: ContainerRun;
  install: ContainerRun;
  test: ContainerRun;
} {
  const { image, baselineVolume, candidateVolume, line, version, nameOf } = request;
  const candidateMount = { volume: candidateVolume, target: WORK_FOLDER, readOnly: false };
  return {
    copy: {
      name: nameOf('copy'),
      image,
      // The baseline is read-only here, and no other container of a candidate mounts it.
      mounts: [{ volume: baselineVolume, target: '/baseline', readOnly: true }, candidateMount],
      network: 'none',
      workdir: WORK_FOLDER,
      command: ['cp', '--archive', '/baseline/.', `${WORK_FOLDER}/`],
    },
    install: {
      name: nameOf('install'),
      image,
      mounts: [candidateMount],
      network: 'outbound',
      workdir: REPOSITORY_IN_CONTAINER,
      command: [
        'node',
        '.github/scripts/compatibility/install-candidate.ts',
        '--line',
        line.id,
        '--version',
        version,
      ],
    },
    test: {
      name: nameOf('test'),
      image,
      mounts: [candidateMount],
      network: 'none',
      workdir: REPOSITORY_IN_CONTAINER,
      command: line.testCommand,
    },
  };
}

/**
 * What the install step's end means. No code of the release has run by then (`--ignore-scripts`,
 * a fresh copy of the baseline), so its status is believed: anything but 0 is "not installed",
 * which is tried again next time.
 */
export function readInstallEnd(end: ContainerEnd): 'installed' | 'skipped' | 'interrupted' {
  if ('stopped' in end) {
    return end.stopped === 'interrupted' ? 'interrupted' : 'skipped';
  }
  return end.status === 0 ? 'installed' : 'skipped';
}

/**
 * What the test step's end means: its exit status, and nothing the container wrote. The release
 * ran in it, so it could have lied, but only about itself; a container that never ends fails.
 */
export function readTestEnd(end: ContainerEnd): Outcome | 'interrupted' {
  if ('stopped' in end) {
    return end.stopped === 'interrupted' ? 'interrupted' : 'failed';
  }
  return end.status === 0 ? 'passed' : 'failed';
}
