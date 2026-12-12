import { fileURLToPath } from 'node:url';
import { includesDrafts } from '../../.vitepress/blogPosts.ts';
import { AUTHORS } from '../../.vitepress/theme/blog/authors.ts';
import { listArticleFiles, withArticles } from '../../.vitepress/theme/blog/blogFiles.ts';

/**
 * One page per author (`/blog/authors/<id>`), for each author with an article in this build: who
 * they are and what they wrote. Its title, description and structured data are filled in by
 * `blogPages.ts`, its body by `BlogAuthorPage.vue`.
 */
const docsDir = fileURLToPath(new URL('../../', import.meta.url));

export default {
  paths() {
    const authorIds = AUTHORS.map((author) => author.id);
    return withArticles(listArticleFiles(docsDir), authorIds, 'author', {
      includeDrafts: includesDrafts(),
    }).map((author) => ({ params: { author } }));
  },
};
