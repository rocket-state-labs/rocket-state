// What the blog's scripts share: the articles as VitePress reads them, and what each article's
// pictures are drawn from. `build-blog-images.mjs` draws the pictures and records, in a manifest,
// what each was drawn from; `check-blog.mjs` (part of `pnpm docs:check`) compares the manifest
// with the articles as they are now, without Chrome.
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig } from 'vitepress';

export const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const blogPublicDir = join(docsDir, 'public/blog');
export const manifestFile = join(docsDir, '.vitepress/theme/blog/shareImages.json');

const blogModules = join(docsDir, '.vitepress/theme/blog');

/** The blog's TypeScript modules, which Node loads as they are (it strips their types). */
export async function loadBlogModules() {
  const [blogPosts, posts, topics, authors, drawCover, contract, site] = await Promise.all([
    import(join(docsDir, '.vitepress/blogPosts.ts')),
    import(join(blogModules, 'posts.ts')),
    import(join(blogModules, 'topics.ts')),
    import(join(blogModules, 'authors.ts')),
    import(join(blogModules, 'cover/drawCover.ts')),
    import(join(blogModules, 'contract.ts')),
    import(join(blogModules, 'site.ts')),
  ]);
  return { blogPosts, posts, topics, authors, drawCover, contract, site };
}

/** Every article file, drafts included, after VitePress has read the site's configuration. */
export async function readArticleFiles() {
  await resolveConfig(docsDir, 'build', 'production');
  const modules = await loadBlogModules();
  const articles = await modules.blogPosts.readArticles();
  return { modules, articles };
}

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

/** The cover a slug and topic draw (also what the share image is drawn on). */
export function coverOf(modules, post) {
  const topic = modules.topics.topicOf(post.topic);
  return modules.drawCover.drawCover({ slug: post.slug, motif: topic.motif, variant: post.cover.variant });
}

/** What an article's share image shows, and so what its manifest entry records. */
export function imageSourceOf(modules, post) {
  const topic = modules.topics.topicOf(post.topic);
  return { title: post.title, topic: topic.name, cover: sha256(coverOf(modules, post)) };
}

/** The covers of the topics, drawn for their tiles from the topic's own seed. */
export function topicCovers(modules) {
  return modules.topics.TOPICS.map((topic) => ({
    slug: `topic-${topic.id}`,
    svg: modules.drawCover.drawCover({ slug: `topic-${topic.id}`, motif: topic.motif }),
  }));
}
