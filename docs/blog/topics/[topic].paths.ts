import { fileURLToPath } from 'node:url';
import { includesDrafts } from '../../.vitepress/blogPosts.ts';
import { listArticleFiles, topicsWithArticles } from '../../.vitepress/theme/blog/blogFiles.ts';
import { TOPICS } from '../../.vitepress/theme/blog/topics.ts';

/**
 * One page per topic (`/blog/topics/<id>`), for each topic that has an article in this build: a
 * topic with nothing published has no page, so the site never shows an empty one. Its title,
 * description and articles are filled in by `blogPages.ts` and `BlogTopicPage.vue`.
 */
const docsDir = fileURLToPath(new URL('../../', import.meta.url));

export default {
  paths() {
    const topicIds = TOPICS.map((topic) => topic.id);
    return topicsWithArticles(listArticleFiles(docsDir), topicIds, {
      includeDrafts: includesDrafts(),
    }).map((topic) => ({ params: { topic } }));
  },
};
