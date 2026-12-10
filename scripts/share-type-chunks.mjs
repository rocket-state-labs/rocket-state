/**
 * Run by `pnpm build`, after tsup has written the library.
 *
 * tsup writes the declarations twice, as `.d.ts` for an `import` and as `.d.cts` for a
 * `require` (one `types` for both made every import an error in a TypeScript project that
 * compiles to CommonJS with `node16`: an ES module's types there are error TS1479). The
 * declarations the entries share (`types-*.d.ts`, the largest file) are the same text twice.
 *
 * So the `.d.ts` copy of each shared declaration file is taken away, and every `.d.ts`
 * imports the `.d.cts` one instead: an ES module may import a CommonJS one. `Origin`, and
 * every other class or branded type of the shared file, is then declared once in a program
 * that imports the package in one file and requires it in another. Each entry keeps its own
 * `.d.ts`, so an editor finds every name where it finds it today.
 */
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const distFolder = fileURLToPath(new URL('../dist/', import.meta.url));
// (`./`, `../` or `../../`, then the name tsup gives a shared declaration file)
const SHARED_DECLARATIONS_IMPORT = /(from '(?:\.\/|(?:\.\.\/)+)types-[A-Za-z0-9_-]+)\.js'/g;

function findFiles(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? findFiles(path) : [path];
  });
}

let pointedCount = 0;
let removedCount = 0;
for (const path of findFiles(distFolder)) {
  if (!path.endsWith('.d.ts')) {
    continue;
  }
  if (/\/types-[^/]+\.d\.ts$/.test(path)) {
    rmSync(path);
    removedCount += 1;
    console.log(`share-type-chunks: removed ${relative(distFolder, path)}`);
    continue;
  }
  const source = readFileSync(path, 'utf8');
  const pointed = source.replace(SHARED_DECLARATIONS_IMPORT, "$1.cjs'");
  if (pointed !== source) {
    writeFileSync(path, pointed);
    pointedCount += 1;
  }
}
// A shared file taken away while nothing was pointed at its `.d.cts` copy would leave every
// entry importing a file that is gone (tsup names its shared declarations another way).
if (removedCount > 0 && pointedCount === 0) {
  throw new Error('share-type-chunks: removed a shared .d.ts, and no .d.ts imported it');
}
console.log(
  `share-type-chunks: ${pointedCount} .d.ts files import the shared .d.cts, ${removedCount} removed`,
);
