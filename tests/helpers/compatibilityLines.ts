/**
 * Lines made up for the compatibility tests, so that no test depends on the versions the
 * configuration supports today.
 */
import type { Line } from '../../.github/scripts/compatibility/lines.ts';

export function makeLine(overrides: Partial<Line> = {}): Line {
  return {
    id: 'zustand',
    name: 'Zustand',
    label: 'Zustand',
    watchdog: 'adapters',
    installs: [{ packageName: 'zustand', installAs: 'zustand' }],
    versionPattern: /^\d+\.\d+\.\d+$/,
    testCommand: ['pnpm', 'exec', 'vitest', 'run', 'tests/adapters.zustand'],
    minimum: '4.0.0',
    excluded: {},
    pinned: ['4.0.0'],
    ...overrides,
  };
}

/** The published versions of one package, as the registry lists them. */
export function publishedFor(
  packageName: string,
  versions: readonly string[],
): Map<string, string[]> {
  return new Map([[packageName, [...versions]]]);
}
