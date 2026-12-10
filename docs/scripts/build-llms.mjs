// Writes docs/public/llms.txt: every page of the site, with its address and what it
// is about, as one plain file a coding agent can fetch first (https://llmstxt.org).
// The skill that `npx rocket-state skills` installs points agents at it.
//
//   node docs/scripts/build-llms.mjs           writes the file
//   node docs/scripts/build-llms.mjs --check   fails when the file on disk is out of date
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(docsDir, 'public/llms.txt');
const SITE = 'https://rocket-state.com';

async function loadSidebar() {
  const javascript = ts.transpileModule(
    readFileSync(join(docsDir, '.vitepress/sidebar.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const file = join(mkdtempSync(join(tmpdir(), 'rocket-llms-')), 'sidebar.mjs');
  writeFileSync(file, javascript);
  return import(pathToFileURL(file).href);
}

/** The Markdown file a route is written in. */
function fileOf(route) {
  const path = route.replace(/\/$/, '');
  const candidates = [join(docsDir, `${path}.md`), join(docsDir, path, 'index.md')];
  return candidates.find((candidate) => existsSync(candidate));
}

function readDescription(route) {
  const file = fileOf(route);
  if (file === undefined) {
    throw new Error(`llms.txt: the sidebar links to ${route}, which has no page`);
  }
  const description = /^description:\s*(.+)$/m.exec(readFileSync(file, 'utf8'));
  return description === null ? '' : description[1].trim().replace(/^["']|["']$/g, '');
}

function listPages(items, pages = []) {
  for (const item of items ?? []) {
    // (A chip under a page links to a heading of that page: the page itself is enough)
    if (item.link !== undefined && !item.link.includes('#')) {
      pages.push({ title: item.text, route: item.link });
    }
    if (item.link === undefined) {
      listPages(item.items, pages);
    }
  }
  return pages;
}

const { sidebar, nav } = await loadSidebar();
const lines = [
  '# Rocket State',
  '',
  '> Fine-grained reactive state for React and TypeScript, with an MCP server that lets a coding agent read what changed, who changed it and what that woke up. Install: `npm install rocket-state`. Agent skills: `npx rocket-state skills`.',
  '',
  'Every page below is plain documentation with runnable samples. Fetch the one for the task at hand.',
];
for (const section of nav) {
  const groups = sidebar[Object.keys(sidebar).find((prefix) => section.link.startsWith(prefix))];
  for (const group of groups ?? []) {
    lines.push('', `## ${section.text}: ${group.text}`, '');
    for (const page of listPages(group.items)) {
      const description = readDescription(page.route);
      lines.push(`- [${page.title}](${SITE}${page.route})${description === '' ? '' : `: ${description}`}`);
    }
  }
}
const text = `${lines.join('\n')}\n`;

if (process.argv.includes('--check')) {
  const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
  if (current !== text) {
    console.error('docs/public/llms.txt is out of date: run `node docs/scripts/build-llms.mjs`.');
    process.exit(1);
  }
} else {
  writeFileSync(outFile, text);
  console.log(`Wrote ${outFile} (${lines.filter((line) => line.startsWith('- ')).length} pages).`);
}
