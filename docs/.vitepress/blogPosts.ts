import { createContentLoader } from 'vitepress';
import type { BlogPost, RawArticle } from './theme/blog/posts.ts';
import { toBlogPost, visiblePosts } from './theme/blog/posts.ts';

/**
 * The blog's articles, read by VitePress's own content loader (so their frontmatter is parsed
 * exactly as their pages' is) and made into `BlogPost`s. Everything that runs in Node reads them
 * here: the head and structured data of each page (`blogPages.ts`), the feeds and Markdown copies
 * (`blogOutput.ts`), the pages' data (`theme/blog/posts.data.ts`) and the scripts of `docs/scripts/`.
 *
 * It needs a resolved VitePress configuration: inside VitePress it has one; a script calls
 * `resolveConfig` first.
 */
export const ARTICLE_PATTERN = 'blog/*.md';

/** A production build leaves drafts out; `vitepress dev` shows them, marked. */
export function includesDrafts(): boolean {
  return process.env.NODE_ENV !== 'production';
}

/** Every article file as VitePress reads it, its source included. */
export async function readArticles(): Promise<RawArticle[]> {
  const articles = await createContentLoader(ARTICLE_PATTERN, { includeSrc: true }).load();
  return articles.filter((article) => article.url !== '/blog/');
}

/** The articles this build shows, newest first. */
export async function loadPosts({ includeDrafts = includesDrafts() } = {}): Promise<BlogPost[]> {
  const articles = await readArticles();
  return visiblePosts(articles.map(toBlogPost), { includeDrafts });
}
