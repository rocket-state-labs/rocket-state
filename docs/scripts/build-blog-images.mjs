// Draws the blog's pictures: an article's own cover (docs/.vitepress/theme/blog/articles/covers.ts)
// or the one `drawCover` makes from its topic (docs/.vitepress/theme/blog/cover/):
//
//   docs/public/blog/covers/<slug>.svg      each article's cover, as its cards load it
//   docs/public/blog/covers/topic-<id>.svg  each topic's cover, for its tile
//   docs/public/blog/share/<slug>.png       each article's share image, 1200 x 630: its cover,
//                                           its title and its topic, as build-og-image.mjs
//                                           draws the site's, in the Chrome the benchmarks use
//   docs/public/blog/share/publisher-logo.png  the logo, square, for the structured data
//
// and records what each share image was drawn from (its title, its topic, its cover) in
// docs/.vitepress/theme/blog/articles/<slug>/share-image.json, which `pnpm docs:check` compares with the
// articles. Drafts are drawn too, so their preview has them; the production build leaves them out.
//
//   pnpm docs:blog-images
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { detectChromePath, launchChrome } from '../../benchmarks/krausest/lib/chrome.mjs';
import { blogPublicDir, coverOf, imageSourceOf, readArticleFiles, shareManifestOf, topicCovers } from './blog-articles.mjs';
import { drawLogo } from './logo.mjs';
import { shareCard } from './blog-share-card.mjs';

const coversDir = join(blogPublicDir, 'covers');
const shareDir = join(blogPublicDir, 'share');
mkdirSync(coversDir, { recursive: true });
mkdirSync(shareDir, { recursive: true });

const { modules, articles } = await readArticleFiles();
const posts = articles.map(modules.posts.toBlogPost);

/** Files of slugs that no longer exist are taken away, so nothing stale is shipped. */
function removeStale(directory, keep) {
  for (const name of readdirSync(directory)) {
    if (!keep.has(name)) rmSync(join(directory, name));
  }
}

const coverFiles = new Set();
for (const post of posts) {
  writeFileSync(join(coversDir, `${post.slug}.svg`), coverOf(modules, post));
  coverFiles.add(`${post.slug}.svg`);
}
for (const { slug, svg } of topicCovers(modules)) {
  writeFileSync(join(coversDir, `${slug}.svg`), svg);
  coverFiles.add(`${slug}.svg`);
}
removeStale(coversDir, coverFiles);

const shareFiles = new Set(['publisher-logo.png']);
const browser = await launchChrome({ chromePath: detectChromePath(), headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  // A cover that tells a story shows its rest in the share image: the frame it ends on, which is
  // what it shows a reader who asked for less motion
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  for (const post of posts) {
    const topic = modules.topics.topicOf(post.topic);
    await page.setContent(await shareCard({ cover: coverOf(modules, post), title: post.title, topic: topic.name }));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(shareDir, `${post.slug}.png`), type: 'png' });
    const manifestFile = shareManifestOf(post.slug);
    mkdirSync(dirname(manifestFile), { recursive: true });
    writeFileSync(manifestFile, `${JSON.stringify(imageSourceOf(modules, post), null, 2)}\n`);
    shareFiles.add(`${post.slug}.png`);
    console.log(`Drew the share image of ${post.slug}`);
  }

  // The publisher's logo: the mark on white, square, as a search engine asks for one
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
  const logo = await drawLogo({ rocketColor: '#16181c', idPrefix: 'publisher' });
  await page.setContent(
    `<body style="margin:0;width:512px;height:512px;display:grid;place-items:center;background:#fff">${logo.replace('<svg ', '<svg style="width:380px" ')}</body>`,
  );
  await page.screenshot({ path: join(shareDir, 'publisher-logo.png'), type: 'png' });
} finally {
  await browser.close();
}
removeStale(shareDir, shareFiles);

console.log(`Wrote ${posts.length} covers and share images, and ${coverFiles.size - posts.length} topic covers.`);
