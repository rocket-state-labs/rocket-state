import { fileURLToPath } from 'node:url';

const sourceFolder = fileURLToPath(new URL('./src', import.meta.url));

/**
 * Sends an import of the package by its own name (`rocket-state`, `rocket-state/adapters/redux`)
 * to its source, in every test run, as `paths` in `tsconfig.json` does for the type checker.
 *
 * Without it such an import resolved through the package's `exports` to `dist/`: the samples
 * and stages of the docs, which import the package as an app does, were tested against whatever
 * was last built, and failed when a build was emptying `dist/` beside them.
 */
export const packageAliases = [
  { find: /^rocket-state$/, replacement: `${sourceFolder}/index.ts` },
  { find: /^rocket-state\/(.+)$/, replacement: `${sourceFolder}/$1/index.ts` },
];
