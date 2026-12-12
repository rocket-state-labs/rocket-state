// Reads the production build (docs/.vitepress/dist) as a crawler receives it, after `vitepress
// build` (`pnpm docs:build` runs it), and fails on what the pages' sources cannot show:
//
//   1. Every page has one <title>, one meta description, and each of the tags a link preview
//      reads exactly once (`REQUIRED_TAGS` in socialHead.ts, and `og:url` in the newest build);
//      no tag of `SINGLE_TAGS` twice.
//   2. Every page of the blog has one canonical link, and refuses no snippet (`nosnippet`,
//      `max-snippet`, `noarchive`, `data-nosnippet`): a page must stay eligible for search
//      results and AI answers.
//   3. Every page's headings are in order: one <h1>, the first heading, and no level skipped.
//      VitePress's sidebar titles its groups with <h2>, before a page's <h1>: that is the theme's
//      chrome, not the page, so it is left out of the check and counted apart, never silenced.
//   4. Every page has its Markdown copy, linked from its head; the home page and the docs pages
//      carry their structured data, and every block of it parses.
//   5. No page of the blog shows a date: no <time>, and no month next to a year in its text (the
//      footer's copyright aside). The real day of publication is the machines' alone.
//   6. No draft is anywhere in the build, every published article has its Markdown copy, the
//      feeds are there, and `robots.txt` is the repository's own file, the only one.
//
//   node docs/scripts/check-built-site.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { docsDir, readArticleFiles } from './blog-articles.mjs';

const distDir = join(docsDir, '.vitepress/dist');
const isLatest = (process.env.DOCS_VERSION_PATH ?? '').replace(/\//g, '') === '';
const { REQUIRED_TAGS, SINGLE_TAGS } = await import(join(docsDir, '.vitepress/socialHead.ts'));
const problems = [];

function listFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/** The levels of a page's headings, in order, the sidebar's left out. */
function headingLevels(html) {
  const body = html.slice(html.indexOf('<body')).replace(/<aside class="VPSidebar[\s\S]*?<\/aside>/, '');
  return [...body.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
}

function headingProblem(levels) {
  if (levels.filter((level) => level === 1).length !== 1) return `has ${levels.filter((level) => level === 1).length} <h1>`;
  if (levels[0] !== 1) return `has an <h${levels[0]}> before its <h1>`;
  for (let index = 1; index < levels.length; index += 1) {
    if (levels[index] > levels[index - 1] + 1) return `skips from <h${levels[index - 1]}> to <h${levels[index]}>`;
  }
  return undefined;
}

let sidebarHeadingsFirst = 0;

/** The structured data a page must carry: the project's on the home page, an article's in the docs. */
function expectedTypes(page) {
  if (page === 'index.html') return ['WebSite', 'Organization', 'SoftwareSourceCode'];
  if (page.startsWith('blog/')) return ['BreadcrumbList'];
  return ['TechArticle', 'BreadcrumbList'];
}

function countIn(head, pattern) {
  return (head.match(pattern) ?? []).length;
}

/**
 * The text with every match taken out, asked again until none is left: taking one out can put
 * the two halves of another side by side.
 */
function withoutEvery(text, pattern) {
  let remaining = text;
  let previous;
  do {
    previous = remaining;
    remaining = remaining.replace(pattern, '');
  } while (remaining !== previous);
  return remaining;
}

const files = listFiles(distDir);
const pages = files.filter((file) => file.endsWith('.html'));
for (const file of pages) {
  const page = relative(distDir, file);
  const html = readFileSync(file, 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  const report = (message) => problems.push(`${page}: ${message}`);
  if (countIn(head, /<title>/g) !== 1) report('has no single <title>');
  if (countIn(head, /<meta name="description"/g) !== 1) report('has no single meta description');
  // (The 404 page is no page of the site's to share or index: it carries the site's own tags only)
  let required = isLatest ? [...REQUIRED_TAGS, 'og:url'] : REQUIRED_TAGS;
  if (page === '404.html') required = [];
  for (const tag of new Set([...required, ...SINGLE_TAGS])) {
    const count = countIn(head, new RegExp(`(?:property|name)="${tag}"`, 'g'));
    if (count > 1) report(`carries ${tag} ${count} times`);
    if (count === 0 && required.includes(tag)) report(`has no ${tag}`);
  }
  if (page !== '404.html') {
    const problem = headingProblem(headingLevels(html));
    if (problem !== undefined) report(problem);
    const all = [...html.slice(html.indexOf('<body')).matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
    if (all[0] !== 1 && headingLevels(html)[0] === 1) sidebarHeadingsFirst += 1;
  }
  if (isLatest && page !== '404.html') {
    const address = `/${page.replace(/(^|\/)index\.html$/, '$1index.md').replace(/\.html$/, '.md')}`;
    if (!existsSync(join(distDir, address))) report(`has no Markdown copy at ${address}`);
    if (!head.includes(`<link rel="alternate" type="text/markdown" href="${address}">`)) report('does not link its Markdown copy');
    const blocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => match[1]);
    const types = [];
    for (const block of blocks) {
      try {
        types.push(JSON.parse(block)['@type']);
      } catch {
        report('carries structured data that does not parse');
      }
    }
    for (const type of expectedTypes(page)) if (!types.includes(type)) report(`has no ${type} structured data`);
  }
  if (!page.startsWith('blog/')) continue;
  if (countIn(head, /<link rel="canonical"/g) !== 1) report('has no single canonical link');
  const shown = withoutEvery(
    html.slice(html.indexOf('<body')).replace(/<footer class="rs-lfoot[\s\S]*?<\/footer>/, ''),
    /<(script|style)[\s\S]*?<\/\1>/g,
  ).replace(/<[^>]+>/g, ' ');
  if (/<time[\s>]/.test(html.slice(html.indexOf('<body')))) report('shows a <time>');
  const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
  if (new RegExp(`\\b${MONTH}\\s+(?:\\d{1,2},?\\s+)?\\d{4}\\b`).test(shown)) report('shows a date');
  if (/nosnippet|max-snippet|noarchive|data-nosnippet/i.test(html)) report('refuses a snippet');
}

if (isLatest) {
  const { modules, articles } = await readArticleFiles();
  const posts = articles.map(modules.posts.toBlogPost);
  const texts = files
    .filter((file) => /\.(html|xml|json|txt|md)$/.test(file) && !file.endsWith('hashmap.json'))
    .map((file) => ({ file: relative(distDir, file), text: readFileSync(file, 'utf8') }));
  for (const post of posts) {
    const copy = join(distDir, `blog/${post.slug}.md`);
    if (!post.isDraft) {
      if (!existsSync(copy)) problems.push(`blog/${post.slug}.md: the Markdown copy is missing`);
      continue;
    }
    for (const { file, text } of texts) {
      if (text.includes(`/blog/${post.slug}`)) problems.push(`${file}: names the draft ${post.slug}`);
    }
    for (const leftover of [copy, join(distDir, `blog/share/${post.slug}.png`), join(distDir, `blog/covers/${post.slug}.svg`)]) {
      if (existsSync(leftover)) problems.push(`${relative(distDir, leftover)}: a file of a draft is in the build`);
    }
  }
  for (const feed of ['blog/feed.xml', 'blog/feed.json']) {
    if (!existsSync(join(distDir, feed))) problems.push(`${feed}: missing`);
  }
  const robots = files.filter((file) => file.endsWith('robots.txt'));
  if (robots.length !== 1 || readFileSync(robots[0], 'utf8') !== readFileSync(join(docsDir, 'public/robots.txt'), 'utf8')) {
    problems.push('robots.txt: the build must carry the repository\'s own file, and only that one');
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in the built site.`);
  process.exit(1);
}
console.log(`Built site check passed: ${pages.length} pages, each with its tags once, its headings in order, its copy and its data.`);
if (sidebarHeadingsFirst > 0) {
  console.log(`(${sidebarHeadingsFirst} pages have VitePress's sidebar group titles, which are <h2>, before their <h1>: the theme's, not the pages'.)`);
}
