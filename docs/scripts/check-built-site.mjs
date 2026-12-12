// Reads the production build (docs/.vitepress/dist) as a crawler receives it, after `vitepress
// build` (`pnpm docs:build` runs it), and fails on what the pages' sources cannot show:
//
//   1. Every page has one <title>, one meta description, and each of the tags a link preview
//      reads exactly once (`REQUIRED_TAGS` in socialHead.ts, and `og:url` in the newest build);
//      no tag of `SINGLE_TAGS` twice.
//   2. Every page of the blog has one canonical link, and refuses no snippet (`nosnippet`,
//      `max-snippet`, `noarchive`, `data-nosnippet`): a page must stay eligible for search
//      results and AI answers.
//   3. No draft is anywhere in the build, every published article has its Markdown copy, the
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

function countIn(head, pattern) {
  return (head.match(pattern) ?? []).length;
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
  if (!page.startsWith('blog/')) continue;
  if (countIn(head, /<link rel="canonical"/g) !== 1) report('has no single canonical link');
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
console.log(`Built site check passed: ${pages.length} pages, each with its tags once.`);
