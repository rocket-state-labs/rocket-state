/**
 * Run by `pnpm build`, after tsup has written the library.
 *
 * An entry that shares code with another one is built as a file that takes its
 * exports from a shared chunk, and tsup adds a line for every other chunk that one
 * needs, with nothing imported from it:
 *
 *     export { asyncPod, onCancel } from '../chunk-AW65NLAX.js';
 *     import '../chunk-JJMXDAZY.js';
 *
 * Such a line asks for the chunk to be run for what running it does. The package says
 * that running its files does nothing (`"sideEffects": false`), which is true, so
 * esbuild leaves the line out and prints a warning about it on every build of every
 * app that imports that entry. The chunk the exports come from imports what it needs
 * by name, so the line is not needed either. It is emptied here, and stays as an
 * empty line, so every other line keeps the number esbuild gave it.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const distFolder = fileURLToPath(new URL('../dist/', import.meta.url));
// (`./`, `../`, or `../../` for an entry two folders down: `collections/react/`)
const BARE_CHUNK_IMPORT = /^import ['"](?:\.\/|(?:\.\.\/)+)chunk-[A-Z0-9]+\.js['"];$/gm;

function findModules(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return findModules(path);
    }
    return name.endsWith('.js') ? [path] : [];
  });
}

let emptiedCount = 0;
for (const path of findModules(distFolder)) {
  const source = readFileSync(path, 'utf8');
  const stripped = source.replace(BARE_CHUNK_IMPORT, () => {
    emptiedCount += 1;
    return '';
  });
  if (stripped !== source) {
    writeFileSync(path, stripped);
  }
}
console.log(`strip-bare-chunk-imports: ${emptiedCount} lines emptied`);
