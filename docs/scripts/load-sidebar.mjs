// Loads `docs/.vitepress/sidebar.ts` in Node, with the files it imports: the docs check and
// the builder of `llms.txt` both read the site's navigation from it.
//
// The sidebar is bundled into one module first (with the esbuild that tsup installs), because
// each library's part of it is a file of its own under `.vitepress/sidebar/`.
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootRequire = createRequire(join(docsDir, '..', 'package.json'));
const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));

/** The sidebar module's exports (`sidebar`, `nav`), and the path of the file they come from. */
export async function loadSidebar() {
  const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  const sidebarPath = join(docsDir, '.vitepress/sidebar.ts');
  const outFile = join(mkdtempSync(join(tmpdir(), 'rocket-sidebar-')), 'sidebar.mjs');
  await build({
    entryPoints: [sidebarPath],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  });
  return { sidebarPath, ...(await import(pathToFileURL(outFile).href)) };
}
