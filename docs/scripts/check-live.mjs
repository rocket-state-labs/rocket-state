// Checks the deployed site, by hand after a deploy, as a crawler and an agent receive it:
//
//   pnpm docs:check:live [origin]          (the origin defaults to https://rocket-state.com)
//
// robots.txt is the repository's file; the sitemap lists what the build listed (when a build is
// in docs/.vitepress/dist); a sample of pages answers 200 with one canonical link and every tag
// a preview reads; a Markdown copy and both feeds answer with the type and headers `_headers`
// promises; llms.txt and llms-full.txt answer; no page carries Cloudflare's address obfuscation
// (`data-cfemail`, `email-protection`), which garbled sample addresses in code; the IndexNow key
// file answers with the key. It prints each check, waits half a second between requests (a few
// dozen at most), and exits 1 when one fails.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origin = (process.argv[2] ?? 'https://rocket-state.com').replace(/\/$/, '');
const { REQUIRED_TAGS } = await import(join(docsDir, '.vitepress/socialHead.ts'));
const { INDEXNOW_KEY, readSitemap } = await import(join(docsDir, '.vitepress/indexNow.ts'));
const PAGES = ['/', '/why/', '/agent/', '/learn/install', '/libraries/redux/', '/blog/'];
let failures = 0;

async function get(path) {
  await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  const response = await fetch(`${origin}${path}`, { headers: { 'user-agent': 'rocket-state-docs-check' }, redirect: 'manual' });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

function check(isTrue, what, detail = '') {
  console.log(`${isTrue ? 'ok  ' : 'FAIL'} ${what}${!isTrue && detail !== '' ? `: ${detail}` : ''}`);
  if (!isTrue) failures += 1;
}

const robots = await get('/robots.txt');
check(robots.status === 200 && robots.text === readFileSync(join(docsDir, 'public/robots.txt'), 'utf8'), 'robots.txt is the repository\'s file', `status ${robots.status}`);

const sitemap = await get('/sitemap.xml');
const live = readSitemap(sitemap.text);
const builtFile = join(docsDir, '.vitepress/dist/sitemap.xml');
if (existsSync(builtFile)) {
  const built = [...readSitemap(readFileSync(builtFile, 'utf8')).keys()].sort();
  const served = [...live.keys()].sort();
  check(JSON.stringify(built) === JSON.stringify(served), `the sitemap lists what the build listed (${served.length} addresses)`, `${built.length} built`);
} else {
  check(sitemap.status === 200 && live.size > 0, `the sitemap answers (${live.size} addresses; no local build to compare with)`);
}

const article = [...live.keys()].find((address) => /\/blog\/[^/]+$/.test(address) && !address.includes('/topics/') && !address.includes('/authors/'));
for (const path of article === undefined ? PAGES : [...PAGES, new URL(article).pathname]) {
  const page = await get(path);
  const head = page.text.slice(0, page.text.indexOf('</head>'));
  const canonicals = (head.match(/<link rel="canonical"/g) ?? []).length;
  const missing = [...REQUIRED_TAGS, 'og:url'].filter((tag) => (head.match(new RegExp(`(?:property|name)="${tag}"`, 'g')) ?? []).length !== 1);
  check(page.status === 200 && canonicals === 1 && missing.length === 0, `${path} answers 200 with one canonical and every tag once`, `status ${page.status}, canonicals ${canonicals}, tags ${missing.join(' ')}`);
  check(!/data-cfemail|email-protection/.test(page.text), `${path} carries no address obfuscation`);
}

for (const [path, page] of [['/index.md', '/'], ['/why/index.md', '/why/']]) {
  const copy = await get(path);
  const type = copy.headers.get('content-type') ?? '';
  const link = copy.headers.get('link') ?? '';
  check(copy.status === 200 && type.startsWith('text/markdown'), `${path} answers as Markdown`, `status ${copy.status}, ${type}`);
  check(link.includes(`<https://rocket-state.com${page}>; rel="canonical"`), `${path} names its page as canonical`, link === '' ? 'no Link header' : link);
}

for (const [path, type] of [['/blog/feed.xml', 'application/rss+xml'], ['/blog/feed.json', 'application/feed+json']]) {
  const feed = await get(path);
  check(feed.status === 200 && (feed.headers.get('content-type') ?? '').startsWith(type), `${path} answers as ${type}`, `status ${feed.status}, ${feed.headers.get('content-type')}`);
}

for (const path of ['/llms.txt', '/llms-full.txt']) {
  const file = await get(path);
  check(file.status === 200 && file.text.startsWith('# Rocket State'), `${path} answers`, `status ${file.status}`);
}

const key = await get(`/${INDEXNOW_KEY}.txt`);
check(key.status === 200 && key.text.trim() === INDEXNOW_KEY, 'the IndexNow key file answers with the key', `status ${key.status}`);

console.log(failures === 0 ? `\nEvery check passed on ${origin}.` : `\n${failures} check(s) failed on ${origin}.`);
process.exit(failures === 0 ? 0 : 1);
