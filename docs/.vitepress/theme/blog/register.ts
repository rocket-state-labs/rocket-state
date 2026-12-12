import type { App } from 'vue';
import { h } from 'vue';
import BlogArticleEnd from './BlogArticleEnd.vue';
import BlogArticleFoot from './BlogArticleFoot.vue';
import BlogArticleHeader from './BlogArticleHeader.vue';
import BlogAuthorPage from './BlogAuthorPage.vue';
import BlogFigure from './BlogFigure.vue';
import BlogFooter from './BlogFooter.vue';
import BlogIndex from './BlogIndex.vue';
import BlogProgress from './BlogProgress.vue';
import BlogTakeaways from './BlogTakeaways.vue';
import BlogTopicPage from './BlogTopicPage.vue';
import Fact from './Fact.vue';
import BlogVisual from './visuals/BlogVisual.vue';

/**
 * The blog's parts. Its pages name three of them (`docs/blog/index.md`, `blog/topics/[topic].md`,
 * `blog/authors/[author].md`),
 * an article may use `<BlogFigure>`, `<BlogVisual>` (its own drawings, `visuals/`) and `<Fact>` (a figure
 * in a sentence, `facts.ts`), and the rest go into the slots of VitePress's layout around
 * an article (each draws nothing on a page that is not the blog's):
 *
 *   layout-top     the reading-progress line
 *   doc-top        the header: trail, title, lede, byline, dates, cover
 *   doc-before     the key takeaways, before the first paragraph
 *   doc-after      the FAQ, the author, the share links
 *   doc-bottom     the way into the docs, related articles, older and newer
 *   layout-bottom  the home page's footer, on every page of the blog
 */
export function registerBlogComponents(app: App): void {
  app.component('BlogIndex', BlogIndex);
  app.component('BlogTopicPage', BlogTopicPage);
  app.component('BlogAuthorPage', BlogAuthorPage);
  app.component('BlogFigure', BlogFigure);
  app.component('BlogVisual', BlogVisual);
  app.component('Fact', Fact);
}

export const blogLayoutSlots = {
  'layout-top': () => h(BlogProgress),
  'doc-top': () => h(BlogArticleHeader),
  'doc-before': () => h(BlogTakeaways),
  'doc-after': () => h(BlogArticleEnd),
  'doc-bottom': () => h(BlogArticleFoot),
  'layout-bottom': () => h(BlogFooter),
};
