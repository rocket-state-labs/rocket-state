/**
 * The `docker` command lines of the container a candidate runs in, built as argument arrays
 * from values this module makes or checks itself. Pure, so that what the container is given is
 * read and tested in one place.
 *
 * Every container runs as the image's unprivileged `node` user with every capability dropped
 * and `no-new-privileges`, in its own process, IPC and mount namespaces (Docker's defaults), with
 * no bind mount of the runner's files, no Docker socket and no variable of the runner's
 * environment: it sees only the volumes it is handed. The one that runs a candidate's code has
 * no network at all.
 */
import { isVersion } from './versions.ts';

/** The image's base: the official Node.js image of the major version every workflow uses. */
export const BASE_IMAGE = 'node:26-slim';

/** Where a candidate's volume is mounted: the repository is `repo/` in it, the pnpm store `store/`. */
export const WORK_FOLDER = '/work';
export const REPOSITORY_IN_CONTAINER = `${WORK_FOLDER}/repo`;
const STORE_IN_CONTAINER = `${WORK_FOLDER}/store`;

/** The install step's exit status when node_modules does not hold exactly the release. */
export const NOT_INSTALLED_EXIT_CODE = 3;

/** Labels every volume and container, so that one left by a killed run can be found. */
export const CONTAINER_LABEL = 'rocket-state-compatibility';

const NAME_SHAPE = /^rocket-state-compatibility-[0-9a-f]{12}(-[a-z]+)?$/;

/** The same variables in every container, and nothing from the runner's environment. */
const CONTAINER_ENVIRONMENT = [
  'CI=true',
  'HUSKY=0',
  'npm_config_update_notifier=false',
  `npm_config_store_dir=${STORE_IN_CONTAINER}`,
];

/** `pnpm@10.17.1` from package.json's `packageManager`; anything else throws. */
export function readPnpmVersion(packageManager: unknown): string {
  const match = typeof packageManager === 'string' ? /^pnpm@(.+)$/.exec(packageManager) : null;
  if (match === null || !isVersion(match[1])) {
    throw new Error(`packageManager must be pnpm@<version>, not ${JSON.stringify(packageManager)}`);
  }
  return match[1];
}

/** The image the candidates run in: Node, the repository's pnpm, and a folder for the volume. */
export function imageDefinition(): string {
  return [
    `FROM ${BASE_IMAGE}`,
    'ARG PNPM_VERSION',
    `RUN npm install --global "pnpm@\${PNPM_VERSION}" && mkdir ${WORK_FOLDER} && chown node:node ${WORK_FOLDER}`,
    'USER node',
    '',
  ].join('\n');
}

export function imageTag(pnpmVersion: string): string {
  return `${CONTAINER_LABEL}:pnpm-${pnpmVersion}`;
}

/** `docker build`, the definition read from standard input, with no build context at all. */
export function buildArguments(pnpmVersion: string): string[] {
  return [
    'build',
    '--pull',
    '--tag',
    imageTag(pnpmVersion),
    '--build-arg',
    `PNPM_VERSION=${pnpmVersion}`,
    '-',
  ];
}

export interface VolumeMount {
  volume: string;
  target: string;
  readOnly: boolean;
}

export interface ContainerRun {
  name: string;
  image: string;
  mounts: readonly VolumeMount[];
  /** `none` for anything that runs a candidate's code; `outbound` (Docker's bridge) to install. */
  network: 'none' | 'outbound';
  workdir: string;
  command: readonly string[];
  /** Standard input is handed to the container (the repository's archive). */
  readsInput?: boolean;
}

export function assertResourceName(name: string): void {
  if (!NAME_SHAPE.test(name)) {
    throw new Error(`Not a name this module made: ${JSON.stringify(name)}`);
  }
}

export function runArguments(run: ContainerRun): string[] {
  assertResourceName(run.name);
  const mounts = run.mounts.flatMap((mount) => {
    assertResourceName(mount.volume);
    const readOnly = mount.readOnly ? ',readonly' : '';
    return ['--mount', `type=volume,source=${mount.volume},target=${mount.target}${readOnly}`];
  });
  return [
    'run',
    '--rm',
    '--name',
    run.name,
    '--label',
    CONTAINER_LABEL,
    '--user',
    'node',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--pids-limit',
    '4096',
    ...(run.network === 'none' ? ['--network', 'none'] : []),
    ...(run.readsInput === true ? ['--interactive'] : []),
    ...CONTAINER_ENVIRONMENT.flatMap((variable) => ['--env', variable]),
    ...mounts,
    '--workdir',
    run.workdir,
    run.image,
    ...run.command,
  ];
}
