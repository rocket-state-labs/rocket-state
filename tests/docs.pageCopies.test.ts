import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { cleanBody, markdownAddressOf } from '../docs/.vitepress/pageMarkdown';
import { COMPONENT_FORMS } from '../docs/.vitepress/theme/markdown/componentForms';
import { byImportance, headerRulesFor, pageOfCopy } from '../docs/.vitepress/copyHeaders';

/**
 * Every page's Markdown copy (`docs/scripts/build-page-copies.mjs`): every component the site
 * registers has a decided form, the figures are read from the repository, and the headers serve
 * the copies. The site's renderer reads its data through the site's aliases, so it is bundled
 * here as the script bundles it.
 */
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const themeDir = join(repoRoot, 'docs/.vitepress/theme');

interface CopyBundle {
  siteRenderer: (url: string) => Parameters<typeof cleanBody>[3];
  homeMarkdown: (description: string) => string;
  BLOCK_FIGURES: Record<string, unknown>;
  INLINE_FIGURES: Record<string, unknown>;
}
let bundle: CopyBundle;

beforeAll(async () => {
  const tsupRequire = createRequire(
    createRequire(join(repoRoot, 'package.json')).resolve('tsup/package.json'),
  );
  const { build } = (await import(pathToFileURL(tsupRequire.resolve('esbuild')).href)) as {
    build: (options: Record<string, unknown>) => Promise<unknown>;
  };
  const outfile = join(mkdtempSync(join(tmpdir(), 'rocket-copies-test-')), 'copyBundle.mjs');
  await build({
    entryPoints: [join(themeDir, 'markdown/copyBundle.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
    alias: {
      '@benchmarks': join(repoRoot, 'benchmarks'),
      '@rocket-internal': join(repoRoot, 'src'),
    },
  });
  bundle = (await import(pathToFileURL(outfile).href)) as CopyBundle;
}, 60_000);

function registeredComponents(): string[] {
  const names = new Set<string>();
  for (const entry of readdirSync(themeDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
    for (const match of readFileSync(join(entry.parentPath, entry.name), 'utf8').matchAll(
      /app\.component\('(\w+)'/g,
    )) {
      names.add(match[1]);
    }
  }
  return [...names].sort();
}

const noSnippets = () => undefined;

describe('the Markdown form of every component', () => {
  it('is decided for every component the site registers, and for none it does not', () => {
    const registered = registeredComponents();
    expect(registered.filter((name) => COMPONENT_FORMS[name] === undefined)).toEqual([]);
    expect(Object.keys(COMPONENT_FORMS).filter((name) => !registered.includes(name))).toEqual([]);
  });

  it('gives every component that shows figures the Markdown of its figures', () => {
    const showsFigures = Object.entries(COMPONENT_FORMS).filter(
      ([, form]) => form.kind === 'figures',
    );
    for (const [name] of showsFigures) {
      expect(name in bundle.BLOCK_FIGURES || name in bundle.INLINE_FIGURES, name).toBe(true);
    }
  });

  it('writes the size limits as a table, read from .size-limit.json', () => {
    const limits = JSON.parse(readFileSync(join(repoRoot, '.size-limit.json'), 'utf8')) as Array<{
      name: string;
      limit: string;
    }>;
    const copy = cleanBody(
      '<SizeLimits />',
      '/why/bundle-size',
      noSnippets,
      bundle.siteRenderer('/why/bundle-size'),
    );
    for (const entry of limits) {
      expect(copy).toContain(`| ${entry.name} | ${entry.limit} |`);
    }
  });

  it('writes a benchmark race as a table of every library, read from the report', () => {
    const copy = cleanBody(
      `<BenchRaces :tests="[['01_run1k', 'Create rows']]" />`,
      '/why/speed',
      noSnippets,
      bundle.siteRenderer('/why/speed'),
    );
    expect(copy).toMatch(/^\*\*Create rows\*\*/);
    expect(copy).toContain('| **Rocket State** |');
    expect(copy.split('\n').filter((line) => line.startsWith('| ')).length).toBeGreaterThan(5);
  });

  it('writes a figure inside a sentence as the figure', () => {
    const comparison = JSON.parse(
      readFileSync(join(repoRoot, 'benchmarks/comparison.json'), 'utf8'),
    ) as {
      addedSize: Array<{ app: string; gzipBytes: number }>;
    };
    const ours = comparison.addedSize.find((entry) => entry.app === 'rocket-keyed');
    const copy = cleanBody(
      'It adds <AddedSize /> of gzip.',
      '/x',
      noSnippets,
      bundle.siteRenderer('/x'),
    );
    expect(copy).toBe(`It adds ${((ours?.gzipBytes ?? 0) / 1024).toFixed(2)} KB of gzip.`);
  });

  it('writes a live demo as one sentence that links to its page', () => {
    const copy = cleanBody(
      '<LiveStage chapter="why" />',
      '/learn/how-it-works',
      noSnippets,
      bundle.siteRenderer('/learn/how-it-works'),
    );
    expect(copy).toBe(
      "*A live demo on the home page's stage of the code beside it, shown on the page: https://rocket-state.com/learn/how-it-works*",
    );
  });

  it('stops on a component with no decided form', () => {
    expect(() => cleanBody('<NoSuchThing />', '/x', noSnippets, bundle.siteRenderer('/x'))).toThrow(
      /has no Markdown form/,
    );
  });
});

describe("the home page's copy", () => {
  it('is an overview of the product: what it is, how to install it, every library, where to start', () => {
    const copy = bundle.homeMarkdown('A description.');
    expect(copy.startsWith('# Rocket State\n\n> A description.')).toBe(true);
    for (const part of [
      '## What it is',
      '## Install',
      'npm install rocket-state',
      'npx rocket-state mcp',
      '## Every library your agent can read',
      '[Redux](https://rocket-state.com/libraries/redux/)',
      '## Where to start',
    ]) {
      expect(copy, part).toContain(part);
    }
  });
});

describe('where the copies are, and the headers that serve them', () => {
  it('puts a copy at its page plus .md, and a folder page at index.md', () => {
    expect(markdownAddressOf('/')).toBe('/index.md');
    expect(markdownAddressOf('/why/')).toBe('/why/index.md');
    expect(markdownAddressOf('/learn/install')).toBe('/learn/install.md');
    expect(pageOfCopy('/why/index.md')).toBe('/why/');
    expect(pageOfCopy('/learn/install.md')).toBe('/learn/install');
  });

  it('gives exact rules, the home page and the articles first, within the 100 rules Pages reads', () => {
    const addresses = Array.from({ length: 150 }, (_unused, index) => `/learn/page-${index}.md`);
    const ordered = byImportance([...addresses, '/blog/an-article.md', '/index.md']);
    expect(ordered.slice(0, 2)).toEqual(['/index.md', '/blog/an-article.md']);
    const existing = '/blog/feed.xml\n  Content-Type: application/rss+xml\n';
    const { text, covered } = headerRulesFor(addresses, existing) as {
      text: string;
      covered: number;
    };
    expect(covered).toBe(99);
    expect(text.split('\n').filter((line) => line.startsWith('/')).length).toBe(100);
    expect(text).toContain(
      '/learn/page-0.md\n  Content-Type: text/markdown; charset=utf-8\n  Link: <https://rocket-state.com/learn/page-0>; rel="canonical"',
    );
  });
});
