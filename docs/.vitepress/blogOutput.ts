import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loadPosts, readArticles } from './blogPosts.ts';
import { authorOf } from './theme/blog/authors.ts';
import { jsonFeed, rssFeed } from './theme/blog/feeds.ts';
import { markdownCopy, readRegion } from './theme/blog/markdownCopy.ts';
import { slugOf, toBlogPost } from './theme/blog/posts.ts';
import { bodyOf } from './theme/blog/readingTime.ts';
import { coverPath, JSON_FEED_PATH, markdownCopyPath, RSS_FEED_PATH, shareImagePath } from './theme/blog/site.ts';
import { topicOf } from './theme/blog/topics.ts';

/**
 * What the production build writes for the blog after its pages (`buildEnd` in `config.ts`): the
 * two feeds and the Markdown copy of every published article. A draft's cover and share image,
 * which `docs/public/` holds so that its preview has them, are taken back out of the build.
 *
 * A build of an older version of the docs has no blog: it writes none of this, and takes out
 * the blog's public files and the files Cloudflare Pages reads from the site root alone.
 */

function writeFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export async function writeBlogOutput(srcDir: string, outDir: string): Promise<void> {
  const posts = await loadPosts();
  const context = { posts, authorOf, topicOf };
  writeFile(join(outDir, RSS_FEED_PATH), rssFeed(context));
  writeFile(join(outDir, JSON_FEED_PATH), jsonFeed(context));

  const readSnippet = (path: string, region: string | undefined): string | undefined => {
    const file = resolve(srcDir, path);
    return existsSync(file) ? readRegion(readFileSync(file, 'utf8'), region) : undefined;
  };
  for (const article of await readArticles()) {
    const post = toBlogPost(article);
    if (!posts.some((published) => published.slug === post.slug)) {
      // A draft: nothing of it is shipped
      rmSync(join(outDir, shareImagePath(post.slug)), { force: true });
      rmSync(join(outDir, coverPath(post.slug)), { force: true });
      continue;
    }
    const copy = markdownCopy({
      post,
      author: authorOf(post.author),
      topic: topicOf(post.topic),
      body: bodyOf(article.src ?? ''),
      readSnippet,
    });
    writeFile(join(outDir, markdownCopyPath(slugOf(post.url))), copy);
  }
}

/** An older version's build: the blog and the files only the site root may carry are removed. */
export function removeBlogFromOlderVersion(outDir: string): void {
  for (const name of ['blog', 'robots.txt', '_headers']) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}
