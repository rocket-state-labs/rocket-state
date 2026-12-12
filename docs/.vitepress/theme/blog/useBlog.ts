import { useData, useRoute } from 'vitepress';
import { computed } from 'vue';
import { authorOf } from './authors.ts';
import { data as posts } from './posts.data.ts';
import { neighboursOf, relatedPosts, slugOf } from './posts.ts';
import { topicOf, TOPICS } from './topics.ts';

/**
 * What a part of the blog knows about the page it is on: the articles this build shows, and,
 * on an article, the article itself, its topic, its author, the articles of its topic and the
 * ones published before and after it. Read from `posts.data.ts`, made at build time.
 */
export function useBlog() {
  const route = useRoute();
  const { frontmatter, site } = useData();

  /** The page's path without the base the site is served under. */
  const path = computed(() => route.path.slice(site.value.base.length - 1).replace(/\.html$/, ''));
  const isBlogPage = computed(() => String(frontmatter.value.pageClass ?? '').includes('rs-blog'));
  const isArticle = computed(() => frontmatter.value.blogArticle === true);

  const post = computed(() => {
    if (!isArticle.value) return undefined;
    const slug = slugOf(path.value);
    return posts.find((candidate) => candidate.slug === slug);
  });
  const topic = computed(() => topicOf(post.value?.topic ?? ''));
  const author = computed(() => authorOf(post.value?.author ?? ''));
  const related = computed(() => (post.value === undefined ? [] : relatedPosts(post.value, posts)));
  const neighbours = computed(() => (post.value === undefined ? {} : neighboursOf(post.value, posts)));

  /** The topics that have an article in this build, each with its count. */
  const topicsInUse = computed(() =>
    TOPICS.map((entry) => ({
      topic: entry,
      count: posts.filter((candidate) => candidate.topic === entry.id).length,
    })).filter((entry) => entry.count > 0),
  );

  return { posts, path, isBlogPage, isArticle, post, topic, author, related, neighbours, topicsInUse };
}
