import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadPosts, readArticles } from './blogPosts.ts';
import { authorOf } from './theme/blog/authors.ts';
import { jsonFeed, rssFeed } from './theme/blog/feeds.ts';
import { toBlogPost } from './theme/blog/posts.ts';
import { coverPath, JSON_FEED_PATH, RSS_FEED_PATH, shareImagePath } from './theme/blog/site.ts';
import { topicOf } from './theme/blog/topics.ts';

/**
 * What the production build writes for the blog after its pages (`buildEnd` in `config.ts`): the
 * two feeds. A draft's cover and share image, which `docs/public/` holds so that its preview has
 * them, are taken back out of the build. (Every page's Markdown copy, an article's included, is
 * written after the build by `docs/scripts/build-page-copies.mjs`.)
 *
 * A build of an older version of the docs has no blog: it writes none of this, and takes out
 * the blog's public files and the files Cloudflare Pages reads from the site root alone.
 */

function writeFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export async function writeBlogOutput(outDir: string): Promise<void> {
  const posts = await loadPosts();
  const context = { posts, authorOf, topicOf };
  writeFile(join(outDir, RSS_FEED_PATH), rssFeed(context));
  writeFile(join(outDir, JSON_FEED_PATH), jsonFeed(context));
  for (const article of await readArticles()) {
    const post = toBlogPost(article);
    if (posts.some((published) => published.slug === post.slug)) continue;
    // A draft: nothing of it is shipped
    rmSync(join(outDir, shareImagePath(post.slug)), { force: true });
    rmSync(join(outDir, coverPath(post.slug)), { force: true });
  }
}

/** An older version's build: the blog and the files only the site root may carry are removed. */
export function removeBlogFromOlderVersion(outDir: string): void {
  for (const name of ['blog', 'robots.txt', '_headers']) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}
