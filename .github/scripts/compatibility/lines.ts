/**
 * The lines the compatibility checks follow: one per library and major series, each with how
 * a release is installed and which tests prove it works.
 *
 * The versions each line supports (`minimum`, `excluded`, `pinned`) are kept apart, in
 * `supported-versions.ts`, so that they are changed in one place.
 */
import { SUPPORTED_VERSIONS } from './supported-versions.ts';

export type LineId =
  | 'react'
  | 'redux'
  | 'redux-toolkit'
  | 'zustand'
  | 'mobx'
  | 'valtio'
  | 'jotai'
  | 'recoil'
  | 'legend-state-2'
  | 'legend-state-3'
  | 'xstate'
  | 'xstate-store'
  | 'tanstack-query';

/** Which daily workflow tests a line, and which review branch records it. */
export type WatchdogId = 'react' | 'adapters';

/** One package of a candidate: `pnpm add -D <installAs>@npm:<packageName>@<version>`. */
export interface PackageInstall {
  packageName: string;
  /** The folder in node_modules the tests import, when it is not the package's own name. */
  installAs: string;
}

export interface Line {
  id: LineId;
  /** The library, as an issue title names it: `Compatibility failure with <name> <version>`. */
  name: string;
  /** The library's row in the README's table, when it differs from `name`. */
  label: string;
  watchdog: WatchdogId;
  /** Every package listed must have published a version for it to be a candidate. */
  installs: readonly PackageInstall[];
  /** The releases this line follows (anchored): a stable series, or one series of betas. */
  versionPattern: RegExp;
  /** Run with no shell. */
  testCommand: readonly string[];
  minimum: string;
  excluded: Readonly<Record<string, string>>;
  pinned: readonly string[];
}

const STABLE = /^\d+\.\d+\.\d+$/;

function samePackage(packageName: string): PackageInstall {
  return { packageName, installAs: packageName };
}

/** The adapter tests of one line: each argument is a path filter Vitest matches against. */
function adapterTests(...pathFilters: string[]): readonly string[] {
  // (No module cache kept on disk between runs: one release's files must never be served
  // to the tests of the next)
  return ['pnpm', 'exec', 'vitest', 'run', '--no-fsModuleCache', ...pathFilters];
}

type LineWithoutVersions = Omit<Line, 'minimum' | 'excluded' | 'pinned'>;

const LINE_DEFINITIONS: readonly LineWithoutVersions[] = [
  {
    id: 'react',
    name: 'React',
    label: 'React',
    watchdog: 'react',
    installs: [samePackage('react'), samePackage('react-dom')],
    versionPattern: STABLE,
    // The whole suite with its coverage thresholds: it includes the adapter of React's hooks.
    testCommand: ['pnpm', 'test:coverage'],
  },
  {
    id: 'redux',
    name: 'Redux',
    label: 'Redux',
    watchdog: 'adapters',
    installs: [samePackage('redux')],
    versionPattern: STABLE,
    testCommand: adapterTests(
      'tests/adapters.redux.test.ts',
      'tests/adapters.reduxStore.test.ts',
      'tests/adapters.reduxTypes.test.ts',
    ),
  },
  {
    id: 'redux-toolkit',
    name: 'Redux Toolkit',
    label: 'Redux Toolkit',
    watchdog: 'adapters',
    installs: [samePackage('@reduxjs/toolkit')],
    versionPattern: STABLE,
    // (Toolkit brings its own Redux: every file of the prefix runs on the store it makes)
    testCommand: adapterTests('tests/adapters.reduxToolkit', 'tests/adapters.reduxTypes.test.ts'),
  },
  {
    id: 'zustand',
    name: 'Zustand',
    label: 'Zustand',
    watchdog: 'adapters',
    installs: [samePackage('zustand')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.zustand'),
  },
  {
    id: 'mobx',
    name: 'MobX',
    label: 'MobX',
    watchdog: 'adapters',
    installs: [samePackage('mobx')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.mobx'),
  },
  {
    id: 'valtio',
    name: 'Valtio',
    label: 'Valtio',
    watchdog: 'adapters',
    installs: [samePackage('valtio')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.valtio'),
  },
  {
    id: 'jotai',
    name: 'Jotai',
    label: 'Jotai',
    watchdog: 'adapters',
    installs: [samePackage('jotai')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.jotai'),
  },
  {
    id: 'recoil',
    name: 'Recoil',
    label: 'Recoil',
    watchdog: 'adapters',
    installs: [samePackage('recoil')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.recoil'),
  },
  {
    id: 'legend-state-2',
    name: 'Legend-State',
    // (The stable releases, which are versions 1 and 2: the id is the name of the slot the
    // tests import them from, `@legendapp/state`, as against `@legendapp/state-v3`)
    label: 'Legend-State 1 and 2',
    watchdog: 'adapters',
    installs: [samePackage('@legendapp/state')],
    versionPattern: /^[12]\.\d+\.\d+$/,
    testCommand: adapterTests('tests/adapters.legend-state'),
  },
  {
    // Version 3 has no stable release yet: its pre-releases are the line (`alpha`, then
    // `beta`, then `next`, which semantic versioning sorts in that order), and its stable
    // releases will be from the day there is one.
    id: 'legend-state-3',
    name: 'Legend-State',
    label: 'Legend-State 3 (pre-releases)',
    watchdog: 'adapters',
    installs: [{ packageName: '@legendapp/state', installAs: '@legendapp/state-v3' }],
    versionPattern: /^3\.\d+\.\d+(-(alpha|beta|next)\.\d+)?$/,
    testCommand: adapterTests('tests/adapters.legend-state'),
  },
  {
    id: 'xstate',
    name: 'XState',
    label: 'XState',
    watchdog: 'adapters',
    installs: [samePackage('xstate')],
    versionPattern: STABLE,
    // (The actors' tests, `@xstate/react` included; the dot leaves out XState Store's)
    testCommand: adapterTests('tests/adapters.xstate.'),
  },
  {
    id: 'xstate-store',
    name: 'XState Store',
    label: 'XState Store',
    watchdog: 'adapters',
    installs: [samePackage('@xstate/store')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.xstateStore'),
  },
  {
    // `@tanstack/query-core`, the client every binding re-exports (`@tanstack/react-query`
    // and the others), from 4.0.0, its first release
    id: 'tanstack-query',
    name: 'TanStack Query',
    label: 'TanStack Query',
    watchdog: 'adapters',
    installs: [samePackage('@tanstack/query-core')],
    versionPattern: STABLE,
    testCommand: adapterTests('tests/adapters.tanstack-query'),
  },
];

export const LINES: readonly Line[] = LINE_DEFINITIONS.map((definition) => ({
  ...definition,
  ...SUPPORTED_VERSIONS[definition.id],
}));

/** Looks a line up by an id from outside (a results file, a command line): null if unknown. */
export function findLine(lineId: unknown): Line | null {
  return LINES.find((line) => line.id === lineId) ?? null;
}

export function linesOfWatchdog(watchdog: WatchdogId): Line[] {
  return LINES.filter((line) => line.watchdog === watchdog);
}

/** The packages whose published versions are listed for a line. */
export function packagesOf(line: Line): string[] {
  return [...new Set(line.installs.map((install) => install.packageName))];
}

/** The `pnpm add -D` arguments that install one version of a line. */
export function installSpecs(line: Line, version: string): string[] {
  return line.installs.map((install) =>
    install.installAs === install.packageName
      ? `${install.packageName}@${version}`
      : `${install.installAs}@npm:${install.packageName}@${version}`,
  );
}
