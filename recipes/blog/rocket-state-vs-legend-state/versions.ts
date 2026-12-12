// The version of an installed package, as its own package.json gives it: the examples print it
// beside what they measured. Rocket State is this repository, whose package.json keeps the first
// version of the release series: it is named by the release whose source it is instead
// (`docs/scripts/blog-release.mjs`), the one a reader installs to run the same code.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

const require = createRequire(import.meta.url);

export function versionOf(name: string): string {
  if (name === 'rocket-state') return releaseOfSource();
  return (
    JSON.parse(readFileSync(require.resolve(`${name}/package.json`), 'utf8')) as { version: string }
  ).version;
}
