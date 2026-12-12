// Checks the docs for the mistakes a reader would trip over, without building the site:
//
//   1. Every TypeScript / TSX sample parses.
//   2. Every name a sample imports from `rocket-state` (or a subpath) is really exported.
//   3. No sample or sentence uses an API name that no longer exists.
//   4. Every internal link, and every chip in the sidebar, points at a page AND a
//      heading that exist. (VitePress checks pages; it does not check `#anchors`.)
//   5. Every recorded run the home page's scenes are drawn from was made on the releases
//      that are installed. (The tests of the site step aside when another React is
//      installed, for the compatibility runs: this is what notices a recording gone stale.)
//   6. Every article of the blog keeps the contract it is written against, and its pictures
//      are up to date (check-blog.mjs).
//
//   node docs/scripts/check-docs.mjs        exits 1 and lists every problem it finds
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { blogTopicRoutes, checkBlog } from './check-blog.mjs';
import { loadSidebar } from './load-sidebar.mjs';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(docsDir, '..');
const problems = [];

function report(file, message) {
  problems.push(`${relative(repoRoot, file)}: ${message}`);
}

// ---------------------------------------------------------------------------
// What the library really exports
// ---------------------------------------------------------------------------

const ENTRY_POINTS = {
  'rocket-state': 'src/index.ts',
  'rocket-state/react': 'src/react/index.ts',
  'rocket-state/async': 'src/async/index.ts',
  'rocket-state/reducer': 'src/reducer/index.ts',
  'rocket-state/devtools': 'src/devtools/index.ts',
  'rocket-state/collections': 'src/collections/index.ts',
  'rocket-state/collections/react': 'src/collections/react/index.ts',
  'rocket-state/adapters': 'src/adapters/index.ts',
  'rocket-state/adapters/redux': 'src/adapters/redux/index.ts',
  'rocket-state/adapters/zustand': 'src/adapters/zustand/index.ts',
  'rocket-state/adapters/mobx': 'src/adapters/mobx/index.ts',
  'rocket-state/adapters/valtio': 'src/adapters/valtio/index.ts',
  'rocket-state/adapters/jotai': 'src/adapters/jotai/index.ts',
  'rocket-state/adapters/recoil': 'src/adapters/recoil/index.ts',
  'rocket-state/adapters/legend-state': 'src/adapters/legend-state/index.ts',
  'rocket-state/adapters/xstate': 'src/adapters/xstate/index.ts',
  'rocket-state/adapters/react': 'src/adapters/react/index.ts',
  'rocket-state/adapters/tanstack-query': 'src/adapters/tanstack-query/index.ts',
};

function readExportedNames() {
  const entryFiles = Object.values(ENTRY_POINTS).map((path) => join(repoRoot, path));
  const program = ts.createProgram(entryFiles, {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.React,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  const exportedNames = {};
  for (const [specifier, path] of Object.entries(ENTRY_POINTS)) {
    const sourceFile = program.getSourceFile(join(repoRoot, path));
    const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
    exportedNames[specifier] = new Set(
      checker.getExportsOfModule(moduleSymbol).map((symbol) => symbol.getName()),
    );
  }
  return exportedNames;
}

// ---------------------------------------------------------------------------
// Reading the pages
// ---------------------------------------------------------------------------

function listMarkdownFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (name === 'node_modules' || name === '.vitepress' || name === 'public') {
      return [];
    }
    if (statSync(path).isDirectory()) {
      return listMarkdownFiles(path);
    }
    return name.endsWith('.md') ? [path] : [];
  });
}

/** `/learn/state/lists` for docs/learn/state/lists.md; `/why/` for docs/why/index.md. */
function routeOf(file) {
  const route = '/' + relative(docsDir, file).replace(/\\/g, '/').replace(/\.md$/, '');
  return route.replace(/\/index$/, '/').replace(/^\/index$/, '/');
}

/**
 * A heading's text without its tags, taken out until a pass changes nothing. The code scanner
 * asks for that of every removal of markup, since some patterns leave markup made of what was
 * around the piece removed. This one does not (a `<` that one pass leaves has no `>` after
 * it), so the second pass finds nothing.
 */
function withoutTags(text) {
  let remaining = text;
  let before;
  do {
    before = remaining;
    remaining = remaining.replace(/<[^>]+>/g, '');
  } while (remaining !== before);
  return remaining;
}

/** The id VitePress gives a heading that has no explicit `{#id}`. */
function slugify(heading) {
  return withoutTags(heading)
    .replace(/`/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s_-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function readHeadingIds(markdownWithoutCode) {
  const ids = new Set();
  for (const line of markdownWithoutCode.split('\n')) {
    const heading = /^#{1,6}\s+(.*?)\s*$/.exec(line);
    if (heading === null) continue;
    const explicitId = /\{#([^}]+)\}\s*$/.exec(heading[1]);
    ids.add(explicitId === null ? slugify(heading[1]) : explicitId[1]);
  }
  return ids;
}

function readCodeBlocks(markdown) {
  const blocks = [];
  const fence = /^```([\w-]*)[^\n]*\n([\s\S]*?)^```\s*$/gm;
  let match;
  while ((match = fence.exec(markdown)) !== null) {
    blocks.push({
      language: match[1],
      code: match[2],
      line: markdown.slice(0, match.index).split('\n').length,
    });
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------

/** Names that were renamed or removed. A sample or sentence that uses one is out of date. */
const REMOVED_API = [
  { pattern: /\bbeginBundle\b|\bendBundle\b/, hint: 'beginBundle / endBundle were removed' },
  { pattern: /(?<![\w.$])bundle\(/, hint: 'bundle() is now launchPods()' },
  { pattern: /(?<![\w.$])until\(/, hint: 'until() is now liftoff()' },
  {
    // An `origin(...)` is the one thing `.refetch()` accepts
    pattern: /\.refetch\(\s*(?!origin\()[^)\s]/,
    hint: '.refetch() takes no fetcher arguments; use .fetch(...)',
  },
  {
    pattern: /\$\.dispatch\(\s*\{/,
    hint: 'dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))',
  },
  {
    // The option takes what `persist()` returns, never a key or an object as such
    pattern: /\bpersist:\s*['"`{]/,
    hint: "the persist option takes persist('key') or persist({ key, storage })",
  },
];

function checkSample(file, block, exportedNames) {
  const isTsx = block.language === 'tsx';
  const where = `sample at line ${block.line}`;
  const transpiled = ts.transpileModule(block.code, {
    reportDiagnostics: true,
    fileName: isTsx ? 'sample.tsx' : 'sample.ts',
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  for (const diagnostic of transpiled.diagnostics ?? []) {
    const text = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
    report(file, `${where} does not parse: ${text}`);
  }

  const source = ts.createSourceFile('sample.tsx', block.code, ts.ScriptTarget.ES2022, true);
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const specifier = statement.moduleSpecifier.text;
    if (!specifier.startsWith('rocket-state')) continue;
    const known = exportedNames[specifier];
    if (known === undefined) {
      report(file, `${where} imports from "${specifier}", which is not an entry point`);
      continue;
    }
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const importedName = (element.propertyName ?? element.name).text;
      if (!known.has(importedName)) {
        report(file, `${where} imports "${importedName}", which "${specifier}" does not export`);
      }
    }
  }
}

function checkRemovedApi(file, markdown) {
  markdown.split('\n').forEach((line, index) => {
    for (const { pattern, hint } of REMOVED_API) {
      if (pattern.test(line)) {
        report(file, `line ${index + 1}: ${hint}`);
      }
    }
  });
}

/**
 * A title or description is one line of YAML. Unquoted, a colon followed by a space in it
 * starts a second key, and the whole site then fails to build with an error about mapping
 * pairs: say so here, in words that name the line.
 */
function checkFrontmatter(file, markdown) {
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(markdown);
  if (frontmatter === null) return;
  for (const line of frontmatter[1].split('\n')) {
    const field = /^(title|description):\s*(.*)$/.exec(line);
    if (field === null) continue;
    const isQuoted = /^(['"]).*\1$/.test(field[2]);
    if (!isQuoted && /:\s/.test(field[2])) {
      report(file, `the ${field[1]} has ": " in it, which YAML reads as a second key: reword it or quote it`);
    }
  }
}

function checkLink(file, target, headingIdsByRoute, description) {
  if (!target.startsWith('/')) return;
  const [path, anchor] = target.split('#');
  // Files served from docs/public are not pages
  if (/\.[a-z0-9]+$/i.test(path)) return;
  const route = path.endsWith('/') ? path : path.replace(/\.md$/, '');
  const headingIds = headingIdsByRoute.get(route) ?? headingIdsByRoute.get(`${route}/`);
  if (headingIds === undefined) {
    report(file, `${description} "${target}" points at a page that does not exist`);
    return;
  }
  if (anchor !== undefined && anchor !== '' && !headingIds.has(anchor)) {
    report(file, `${description} "${target}": the page has no heading with id "${anchor}"`);
  }
}

function collectSidebarLinks(items, links = []) {
  for (const item of items ?? []) {
    if (item.link !== undefined) links.push(item.link);
    collectSidebarLinks(item.items, links);
  }
  return links;
}

// ---------------------------------------------------------------------------

const exportedNames = readExportedNames();
const files = listMarkdownFiles(docsDir);
const pages = files.map((file) => {
  const markdown = readFileSync(file, 'utf8');
  const withoutCode = markdown.replace(/^```[\s\S]*?^```\s*$/gm, '');
  return { file, markdown, withoutCode, route: routeOf(file) };
});
const headingIdsByRoute = new Map(
  pages.map((page) => [page.route, readHeadingIds(page.withoutCode)]),
);
// A topic's page and an author's page of the blog are each made from one file, for every one
// with a published article (`blog/topics/[topic].md`, `blog/authors/[author].md`); their
// headings are drawn by `BlogTopicPage.vue` and `BlogAuthorPage.vue`
for (const route of await blogTopicRoutes()) {
  headingIdsByRoute.set(route, new Set(['articles', 'other-topics']));
}

let sampleCount = 0;
for (const page of pages) {
  checkRemovedApi(page.file, page.markdown);
  checkFrontmatter(page.file, page.markdown);
  for (const block of readCodeBlocks(page.markdown)) {
    if (block.language === 'ts' || block.language === 'tsx') {
      sampleCount += 1;
      checkSample(page.file, block, exportedNames);
    }
  }
  const linkPattern = /\]\(([^)\s]+)\)|href="([^"]+)"/g;
  let link;
  while ((link = linkPattern.exec(page.withoutCode)) !== null) {
    checkLink(page.file, link[1] ?? link[2], headingIdsByRoute, 'link');
  }
}

const { sidebarPath, sidebar, nav } = await loadSidebar();
const sidebarLinks = [
  ...Object.values(sidebar).flatMap((groups) => collectSidebarLinks(groups)),
  // (A menu of the header has no link of its own: its entries do)
  ...collectSidebarLinks(nav),
];
for (const link of sidebarLinks) {
  checkLink(sidebarPath, link, headingIdsByRoute, 'sidebar entry');
}

// The pages of the docs an article of each topic leads into at its end
const { TOPICS } = await import(join(docsDir, '.vitepress/theme/blog/topics.ts'));
const topicsFile = join(docsDir, '.vitepress/theme/blog/topics.ts');
for (const topic of TOPICS) {
  for (const page of topic.nextPages) {
    checkLink(topicsFile, page.link, headingIdsByRoute, `the next page of the topic "${topic.id}"`);
  }
}

// ---------------------------------------------------------------------------
// The blog's articles: their contract and their pictures
// ---------------------------------------------------------------------------

for (const { file, message } of await checkBlog()) {
  report(file, message);
}

// ---------------------------------------------------------------------------
// The recorded runs of the home page's scenes, and the releases installed
// ---------------------------------------------------------------------------

const fixturesDir = join(docsDir, '.vitepress/theme/landing/scene/fixtures');
const installedRequire = createRequire(join(repoRoot, 'package.json'));
for (const name of readdirSync(fixturesDir).filter((file) => file.endsWith('.json'))) {
  const fixtureFile = join(fixturesDir, name);
  const { capturedWith } = JSON.parse(readFileSync(fixtureFile, 'utf8'));
  for (const [packageName, capturedVersion] of Object.entries(capturedWith)) {
    const installedVersion = installedRequire(`${packageName}/package.json`).version;
    if (installedVersion !== capturedVersion) {
      report(
        fixtureFile,
        `recorded with ${packageName}@${capturedVersion}, and ${installedVersion} is installed: ` +
          'record it again with `pnpm docs:hero-scenes`',
      );
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in the docs.`);
  process.exit(1);
}
console.log(
  `Docs check passed: ${pages.length} pages, ${sampleCount} samples, ${sidebarLinks.length} sidebar links.`,
);
