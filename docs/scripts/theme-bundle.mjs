// The theme's modules that read the repository's data through the site's aliases (`@benchmarks`,
// `@rocket-internal`), bundled for Node as VitePress would resolve them: the Markdown copies'
// renderer, and what the blog's check asks of an article's figures and visuals.
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { docsDir } from './blog-articles.mjs';

const repoRoot = resolve(docsDir, '..');

/**
 * Vite's eager `import.meta.glob` of a file in every folder, which finds each article's folder
 * (`theme/blog/articles/`), written out for esbuild as one import per folder that has the file.
 */
const GLOB = /import\.meta\.glob[\s\S]*?\('\.\/\*\/([^']+)'[\s\S]*?\{\s*eager:\s*true\s*\}\)/g;

const articleGlobs = {
  name: 'article-globs',
  setup(build) {
    build.onLoad({ filter: /theme[\\/]blog[\\/]articles[\\/][^\\/]+\.ts$/ }, (args) => {
      const source = readFileSync(args.path, 'utf8');
      const folder = dirname(args.path);
      const imports = [];
      const contents = source.replace(GLOB, (_whole, file) => {
        const entries = readdirSync(folder)
          .filter((name) => existsSync(join(folder, name, file)))
          .map((name) => {
            const binding = `__found${imports.length}`;
            imports.push(`import * as ${binding} from './${name}/${file}';`);
            return `'./${name}/${file}': ${binding}`;
          });
        return `{ ${entries.join(', ')} }`;
      });
      return { contents: `${imports.join('\n')}\n${contents}`, loader: 'ts' };
    });
  },
};

export async function loadThemeBundle() {
  const tsupRequire = createRequire(createRequire(join(repoRoot, 'package.json')).resolve('tsup/package.json'));
  const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  const outfile = join(mkdtempSync(join(tmpdir(), 'rocket-theme-')), 'copyBundle.mjs');
  await build({
    entryPoints: [join(docsDir, '.vitepress/theme/markdown/copyBundle.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
    plugins: [articleGlobs],
    alias: { '@benchmarks': join(repoRoot, 'benchmarks'), '@rocket-internal': join(repoRoot, 'src') },
  });
  return import(pathToFileURL(outfile).href);
}
