/**
 * What npm has published, read with `npm view`. Only the report and test steps call it, with
 * package names from the configuration.
 */
import { capture } from './commands.ts';
import { packagesOf, type Line } from './lines.ts';
import type { PublishedVersions } from './selection.ts';

export function listPublishedVersions(packageName: string): string[] {
  const parsed: unknown = JSON.parse(capture('npm', ['view', packageName, 'versions', '--json']));
  // npm prints a lone version as a string, not as a list of one.
  const versions = Array.isArray(parsed) ? parsed : [parsed];
  return versions.filter((version): version is string => typeof version === 'string');
}

export function listPublishedVersionsForLines(lines: readonly Line[]): PublishedVersions {
  const published = new Map<string, string[]>();
  for (const packageName of new Set(lines.flatMap(packagesOf))) {
    published.set(packageName, listPublishedVersions(packageName));
  }
  return published;
}
