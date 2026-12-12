// Writes the Markdown copy of every page of the newest build, after `vitepress build` (`pnpm
// docs:build` runs it): each at its address plus `.md` (a folder's page at its `index.md`), for a
// coding agent, which reads a page's Markdown far more often than its HTML. Then `llms-full.txt`:
// every page's copy, in the order of `llms.txt` (the sidebar's order), and the `_headers` rules
// that serve the copies as Markdown naming their pages as canonical.
//
// A page's components are written by the site's renderer (`theme/markdown/`): figures as the
// figures, the page's own words kept, a live demo as a sentence that links to it. That module
// reads the repository's data through the site's aliases, so it is bundled first, as
// `load-sidebar.mjs` bundles the sidebar.
//
//   node docs/scripts/build-page-copies.mjs
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { docsDir, readArticleFiles } from './blog-articles.mjs';

const repoRoot = resolve(docsDir, '..');
const distDir = join(docsDir, '.vitepress/dist');
const SITE = 'https://rocket-state.com';

async function loadRenderer() {
  const tsupRequire = createRequire(createRequire(join(repoRoot, 'package.json')).resolve('tsup/package.json'));
  const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  const outfile = join(mkdtempSync(join(tmpdir(), 'rocket-copies-')), 'copyBundle.mjs');
  await build({
    entryPoints: [join(docsDir, '.vitepress/theme/markdown/copyBundle.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
    alias: { '@benchmarks': join(repoRoot, 'benchmarks'), '@rocket-internal': join(repoRoot, 'src') },
  });
  return import(pathToFileURL(outfile).href);
}

const { modules } = await readArticleFiles();
const { createContentLoader } = await import('vitepress');
const { pageToMarkdown, markdownAddressOf, readRegion } = await import(join(docsDir, '.vitepress/pageMarkdown.ts'));
const { markdownCopy } = await import(join(docsDir, '.vitepress/theme/blog/markdownCopy.ts'));
const { headerRulesFor } = await import(join(docsDir, '.vitepress/copyHeaders.ts'));
const { siteRenderer, homeMarkdown } = await loadRenderer();
const { posts: postsModule, topics, authors, site, blogPosts } = modules;

const readSnippet = (path, region) => {
  const file = resolve(docsDir, path);
  return existsSync(file) ? readRegion(readFileSync(file, 'utf8'), region) : undefined;
};
const description = site.SITE_DESCRIPTION;

const copies = new Map();
function write(url, markdown) {
  const address = markdownAddressOf(url);
  const file = join(distDir, address);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, markdown);
  copies.set(address, markdown);
}

// Every page written in Markdown, the blog's articles with their facts around them
const posts = await blogPosts.loadPosts({ includeDrafts: false });
const published = new Set(posts.map((post) => post.url));
const pages = await createContentLoader('**/*.md', { includeSrc: true }).load();
for (const page of pages) {
  const url = page.url;
  if (url.includes('[')) continue; // a topic's or an author's page is written below
  if (/^\/blog\/[^/]+$/.test(url) && !published.has(url)) continue; // a draft is not on the site
  if (url === '/') {
    write('/', homeMarkdown(description));
    continue;
  }
  const renderer = siteRenderer(url);
  if (published.has(url)) {
    const post = postsModule.toBlogPost(page);
    write(url, markdownCopy({ post, author: authors.authorOf(post.author), topic: topics.topicOf(post.topic), source: page.src ?? '', readSnippet, renderer }));
    continue;
  }
  if (url === '/blog/') continue;
  const title = String(page.frontmatter.title ?? /^# (.+)$/m.exec(page.src ?? '')?.[1] ?? '');
  write(url, pageToMarkdown({ url, title, description: String(page.frontmatter.description ?? description), source: page.src ?? '', readSnippet, renderer }));
}

// The blog's lists: the index, each topic's page and each author's, as lists of articles
const item = (post) => `- [${post.title}](${SITE}${markdownAddressOf(post.url)}): Published ${post.date}. ${post.description}`;
const listPage = (url, title, lede, chosen) =>
  `# ${title}\n\n> ${lede}\n\n## Articles\n\n${chosen.length === 0 ? 'No article is published yet.' : chosen.map(item).join('\n')}\n\n---\n\nThe page this copy was written from: ${SITE}${url}\n`;
write('/blog/', listPage('/blog/', site.BLOG_TITLE, site.BLOG_DESCRIPTION, posts));
for (const topic of topics.TOPICS) {
  const chosen = posts.filter((post) => post.topic === topic.id);
  if (chosen.length > 0) write(site.topicPath(topic.id), listPage(site.topicPath(topic.id), topic.name, topic.description, chosen));
}
for (const author of authors.AUTHORS) {
  const chosen = posts.filter((post) => post.author === author.id);
  if (chosen.length > 0) write(site.authorPath(author.id), listPage(site.authorPath(author.id), author.name, author.bio, chosen));
}

// llms-full.txt: every copy, in the order llms.txt lists the pages, then any page it does not list
const llms = readFileSync(join(distDir, 'llms.txt'), 'utf8');
const ordered = ['/index.md', ...[...llms.matchAll(/\]\(https:\/\/rocket-state\.com(\/[^)\s]*\.md)\)/g)].map((match) => match[1])];
const rest = [...copies.keys()].filter((address) => !ordered.includes(address)).sort();
const full = [...new Set([...ordered, ...rest])].filter((address) => copies.has(address)).map((address) => copies.get(address).trim());
const fullText = `${full.join('\n\n\n')}\n`;
writeFileSync(join(distDir, 'llms-full.txt'), fullText);

// The headers that serve the copies
const headersFile = join(distDir, '_headers');
const { text: rules, covered } = headerRulesFor([...copies.keys()], readFileSync(headersFile, 'utf8'));
writeFileSync(headersFile, rules);
console.log(
  `Wrote ${copies.size} Markdown copies, llms-full.txt (${Math.round(fullText.length / 1024)} kB), and headers for ${covered} of them.`,
);
