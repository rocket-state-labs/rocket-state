// Writes docs/public/llms.txt: every page of the site, with its address and what it
// is about, as one plain file a coding agent can fetch first (https://llmstxt.org).
// The skill that `npx rocket-state skills` installs points agents at it.
//
//   node docs/scripts/build-llms.mjs           writes the file
//   node docs/scripts/build-llms.mjs --check   fails when the file on disk is out of date
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readArticleFiles } from './blog-articles.mjs';
import { loadSidebar } from './load-sidebar.mjs';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(docsDir, 'public/llms.txt');
const SITE = 'https://rocket-state.com';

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

/** A page's Markdown copy (its address plus `.md`, a folder's at `index.md`), which every link names. */
function markdownAddress(route) {
  return route.endsWith('/') ? `${route}index.md` : `${route}.md`;
}

const { sidebar, nav } = await loadSidebar();
const lines = [
  '# Rocket State',
  '',
  "> Rocket State lets a coding agent read the state of a running app. Its MCP server (`npx rocket-state mcp`) shows what every interaction changed, who changed it, what that woke up and what threw, for state kept in Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's own hooks (one adapter call per store), and for Rocket State's own reactive state engine for React and TypeScript, which is built around that server. Install: `npm install rocket-state`. Agent skills: `npx rocket-state skills`.",
  '',
  'Every page below is plain documentation with runnable samples, linked at its Markdown copy (its address plus `.md`; the HTML page is the same address without it). Fetch the one for the task at hand, or every page at once: https://rocket-state.com/llms-full.txt. The Agent and Libraries sections cover any state library; the Engine section is Rocket State\'s own state.',
];

/** The sidebar a link of the header opens: the one whose prefix the link starts with. */
function sidebarOf(link) {
  const prefix = Object.keys(sidebar)
    .filter((candidate) => link.startsWith(candidate))
    .sort((one, other) => other.length - one.length)[0];
  return prefix === undefined ? [] : sidebar[prefix];
}

/**
 * Each library's own sidebar, in the order the header's Libraries menu lists them (the order of
 * `LIBRARIES`). A library whose pages are elsewhere (Rocket State's, in the Engine), or that has
 * no pages yet, has no sidebar here and is left out.
 */
function librarySidebars(menuItems) {
  return menuItems
    .map((item) => item.props?.id)
    .map((id) => sidebar[`/libraries/${id}/`] ?? [])
    .filter((groups) => groups.length > 0);
}

// A page is listed once, under the first section that links to it
const listedRoutes = new Set();

/**
 * Lists a group's pages under a heading. `belongs` leaves out a page of another section that the
 * group links to (the Agent sidebar's way to the Libraries page), so it is listed where it lives.
 */
function addGroup(sectionName, groupName, items, belongs = () => true) {
  const pages = listPages(items).filter((page) => !listedRoutes.has(page.route) && belongs(page));
  if (pages.length === 0) {
    return;
  }
  lines.push('', `## ${sectionName}: ${groupName}`, '');
  for (const page of pages) {
    listedRoutes.add(page.route);
    const description = readDescription(page.route);
    lines.push(`- [${page.title}](${SITE}${markdownAddress(page.route)})${description === '' ? '' : `: ${description}`}`);
  }
}

for (const section of nav) {
  // The Libraries menu has no link of its own: its page lists every library, and each library
  // has a sidebar of its own. Every group of a library's sidebar is listed under one heading, the
  // library's name as its pages write it (the text of its sidebar's first group), so that a
  // group named alike in every library ("What the agent reads") stays with its own library.
  if (section.link === undefined) {
    addGroup(section.text, 'Every library', [{ text: 'Every library your agent can read', link: '/libraries/' }]);
    for (const groups of librarySidebars(section.items)) {
      addGroup(section.text, groups[0].text, groups);
    }
    continue;
  }
  // A section's own pages are those its header link marks active (the Engine's are three parts)
  const ownAddress = new RegExp(section.activeMatch);
  for (const group of sidebarOf(section.link)) {
    addGroup(section.text, group.text, group.items, (page) => ownAddress.test(page.route));
  }
}
// The blog: each published article, newest first, linked at its copy in plain Markdown (its
// address plus `.md`, as llmstxt.org has it), with its dates and description (a draft is never
// listed: it is not on the site)
const { modules, articles } = await readArticleFiles();
const published = modules.posts.visiblePosts(articles.map(modules.posts.toBlogPost), { includeDrafts: false });
lines.push('', '## Blog', '', `- [${modules.site.BLOG_TITLE}](${SITE}/blog/index.md): ${modules.site.BLOG_DESCRIPTION}`);
for (const post of published) {
  const dates = post.updated === undefined ? `Published ${post.date}.` : `Published ${post.date}, updated ${post.updated}.`;
  lines.push(`- [${post.title}](${SITE}${post.url}.md): ${dates} ${post.description}`);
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
