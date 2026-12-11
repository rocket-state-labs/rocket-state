import { describe, expect, it } from 'vitest';
import {
  BASE_IMAGE,
  buildArguments,
  imageDefinition,
  readPnpmVersion,
  runArguments,
  type ContainerRun,
} from '../.github/scripts/compatibility/container-arguments.ts';
import {
  baselineRuns,
  candidateRuns,
  readInstallEnd,
  readTestEnd,
} from '../.github/scripts/compatibility/container-steps.ts';
import { findLine } from '../.github/scripts/compatibility/lines.ts';

const NAME = 'rocket-state-compatibility-0123456789ab';
const nameOf = (step: string) => `${NAME}-${step}`;
const react = findLine('react');
if (react === null) {
  throw new Error('No react line');
}

const runs = candidateRuns({
  image: 'rocket-state-compatibility:pnpm-10.17.1',
  baselineVolume: `${NAME}-baseline`,
  candidateVolume: `${NAME}-candidate`,
  line: react,
  version: '19.3.1',
  nameOf,
});

/** The value after a flag, for each time the flag is given. */
function valuesOf(args: readonly string[], flag: string): string[] {
  return args.flatMap((argument, index) => (argument === flag ? [args[index + 1]] : []));
}

describe('Every container', () => {
  const allRuns: ContainerRun[] = [
    runs.copy,
    runs.install,
    runs.test,
    ...Object.values(baselineRuns('image', `${NAME}-baseline`, nameOf)),
  ];

  it.each(allRuns.map((run) => [run.name, run]))(
    '%s runs unprivileged, mounts named volumes alone and hands on no variable of the runner',
    (_name, run) => {
      const args = runArguments(run);
      expect(args.slice(0, 2)).toEqual(['run', '--rm']);
      expect(valuesOf(args, '--user')).toEqual(['node']);
      expect(valuesOf(args, '--cap-drop')).toEqual(['ALL']);
      expect(valuesOf(args, '--security-opt')).toEqual(['no-new-privileges']);
      for (const mount of valuesOf(args, '--mount')) {
        expect(mount).toMatch(/^type=volume,source=rocket-state-compatibility-[0-9a-f]{12}-/);
      }
      // No bind mount, no socket, no host namespace, no privilege, no environment passed through.
      const forbidden = /^(-v|--volume|--privileged|--pid|--ipc|--userns|--env-file|--device)$/;
      expect(args.filter((argument) => forbidden.test(argument))).toEqual([]);
      expect(valuesOf(args, '--network').every((network) => network === 'none')).toBe(true);
      expect(args.join(' ')).not.toMatch(/docker\.sock|type=bind|=host\b|GITHUB|ACTIONS_|TOKEN/);
      for (const variable of valuesOf(args, '--env')) {
        expect(variable).toMatch(/^[A-Za-z_]+=/);
      }
    },
  );

  it('refuses a name or a volume it did not make', () => {
    expect(() => runArguments({ ...runs.test, name: 'x; docker ps' })).toThrow('Not a name');
    expect(() =>
      runArguments({
        ...runs.test,
        mounts: [{ volume: '/var/run/docker.sock', target: '/socket', readOnly: false }],
      }),
    ).toThrow('Not a name');
  });
});

describe("A candidate's containers", () => {
  it('run the release only in the test step, and that step has no network', () => {
    expect(runs.test.command).toEqual(react.testCommand);
    expect(runArguments(runs.test)).toEqual(expect.arrayContaining(['--network', 'none']));
    expect(runArguments(runs.copy)).toEqual(expect.arrayContaining(['--network', 'none']));
  });

  it('install with network, through the engine, with install scripts switched off', () => {
    expect(runs.install.network).toBe('outbound');
    expect(runs.install.command).toEqual([
      'node',
      '.github/scripts/compatibility/install-candidate.ts',
      '--line',
      'react',
      '--version',
      '19.3.1',
    ]);
  });

  it('mount the baseline read-only, and only to copy it', () => {
    const baselineMounts = [runs.copy, runs.install, runs.test].flatMap((run) =>
      run.mounts.filter((mount) => mount.volume.endsWith('-baseline')),
    );
    expect(baselineMounts).toEqual([
      { volume: `${NAME}-baseline`, target: '/baseline', readOnly: true },
    ]);
    expect(runArguments(runs.copy)).toContain(
      `type=volume,source=${NAME}-baseline,target=/baseline,readonly`,
    );
  });
});

describe('What a container reports', () => {
  it('is its exit status alone', () => {
    expect(readTestEnd({ status: 0 })).toBe('passed');
    expect(readTestEnd({ status: 1 })).toBe('failed');
    // A release that exits as if Ctrl-C were pressed is a failure, not an interruption.
    expect(readTestEnd({ status: 130 })).toBe('failed');
    expect(readTestEnd({ stopped: 'timed out' })).toBe('failed');
    expect(readTestEnd({ stopped: 'interrupted' })).toBe('interrupted');
  });

  it('makes a release that could not be installed a skip, tried again next time', () => {
    expect(readInstallEnd({ status: 0 })).toBe('installed');
    expect(readInstallEnd({ status: 3 })).toBe('skipped');
    expect(readInstallEnd({ stopped: 'timed out' })).toBe('skipped');
    expect(readInstallEnd({ stopped: 'interrupted' })).toBe('interrupted');
  });
});

describe('The image', () => {
  it('is the official Node image of the workflows, with the repository pnpm, run as node', () => {
    const definition = imageDefinition();
    expect(definition.startsWith(`FROM ${BASE_IMAGE}\n`)).toBe(true);
    expect(BASE_IMAGE).toBe('node:26-slim');
    expect(definition).toContain('npm install --global "pnpm@${PNPM_VERSION}"');
    expect(definition.trim().endsWith('USER node')).toBe(true);
  });

  it('is built with no context, from the pnpm version of package.json', () => {
    expect(buildArguments('10.17.1')).toEqual([
      'build',
      '--pull',
      '--tag',
      'rocket-state-compatibility:pnpm-10.17.1',
      '--build-arg',
      'PNPM_VERSION=10.17.1',
      '-',
    ]);
    expect(readPnpmVersion('pnpm@10.17.1')).toBe('10.17.1');
  });

  it.each([
    'npm@10.0.0',
    'pnpm@latest',
    'pnpm@10.17.1 && curl evil',
    'pnpm@10.17.1+sha512.abc',
    'pnpm@$(id)',
    undefined,
    42,
  ])('refuses the packageManager %j', (packageManager) => {
    expect(() => readPnpmVersion(packageManager)).toThrow('packageManager must be pnpm@');
  });
});
