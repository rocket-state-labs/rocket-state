import type { HeadConfig, PageData } from 'vitepress';
import { loadPosts } from './blogPosts.ts';
import type { SocialPage } from './socialHead.ts';
import { authorOf } from './theme/blog/authors.ts';
import { lastChanged, slugOf } from './theme/blog/posts.ts';
import type { BlogPost } from './theme/blog/posts.ts';
import {
  absoluteUrl,
  BLOG_DESCRIPTION,
  BLOG_PATH,
  BLOG_TITLE,
  JSON_FEED_PATH,
  markdownCopyPath,
  RSS_FEED_PATH,
  shareImagePath,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  SITE_IMAGE,
  topicPath,
} from './theme/blog/site.ts';
import type { JsonLd } from './theme/blog/structuredData.ts';
import {
  blogData,
  blogPostingData,
  breadcrumbData,
  collectionPageData,
  faqPageData,
  jsonLdText,
} from './theme/blog/structuredData.ts';
import { topicOf } from './theme/blog/topics.ts';

/**
 * What the configuration does to a page of the blog (`transformPageData` in `config.ts`): its
 * layout (the home page's header and footer, no docs sidebar), the links to its feeds and its
 * Markdown copy, its structured data, and what it tells a link preview (returned, for
 * `socialHead`). A page that is not the blog's is left as it is, and `undefined` is returned.
 */
export type BlogPageKind = 'index' | 'topic' | 'article';

export function blogPageKind(relativePath: string): BlogPageKind | undefined {
  if (relativePath === 'blog/index.md') return 'index';
  if (relativePath === 'blog/topics/[topic].md' || /^blog\/topics\/[\w-]+\.md$/.test(relativePath)) return 'topic';
  if (/^blog\/[\w-]+\.md$/.test(relativePath)) return 'article';
  return undefined;
}

const HOME = { name: 'Rocket State', path: '/' };
const BLOG = { name: 'Blog', path: BLOG_PATH };

function jsonLd(data: JsonLd): HeadConfig {
  return ['script', { type: 'application/ld+json' }, jsonLdText(data)];
}

const FEED_LINKS: HeadConfig[] = [
  ['link', { rel: 'alternate', type: 'application/rss+xml', title: BLOG_TITLE, href: RSS_FEED_PATH }],
  ['link', { rel: 'alternate', type: 'application/feed+json', title: BLOG_TITLE, href: JSON_FEED_PATH }],
];

const SITE_SHARE = {
  url: absoluteUrl(SITE_IMAGE),
  width: SHARE_IMAGE_WIDTH,
  height: SHARE_IMAGE_HEIGHT,
  alt: 'Rocket State: state your AI can actually see.',
};

function articleSocial(post: BlogPost, section: string): SocialPage {
  return {
    title: post.title,
    description: post.description,
    url: absoluteUrl(post.url),
    type: 'article',
    image: {
      url: absoluteUrl(shareImagePath(post.slug)),
      width: SHARE_IMAGE_WIDTH,
      height: SHARE_IMAGE_HEIGHT,
      alt: `${post.title}, on the Rocket State blog`,
    },
    article: {
      publishedTime: post.date,
      modifiedTime: lastChanged(post),
      section,
      tags: post.keywords,
    },
  };
}

export async function transformBlogPage(pageData: PageData): Promise<SocialPage | undefined> {
  const kind = blogPageKind(pageData.relativePath);
  if (kind === undefined) return undefined;
  const { frontmatter } = pageData;
  frontmatter.head ??= [];
  const head = frontmatter.head as HeadConfig[];
  // The blog wears the home page's header and footer (`rs-landing`), and has no docs sidebar
  frontmatter.pageClass = `rs-landing rs-blog rs-blog-${kind}`;
  frontmatter.sidebar = false;
  frontmatter.editLink = false;
  // A date of the blog is typed in the article, never read from git (pull requests are squashed)
  frontmatter.lastUpdated = false;
  delete pageData.lastUpdated;
  frontmatter.prev = false;
  frontmatter.next = false;
  head.push(...FEED_LINKS);
  const posts = await loadPosts();

  if (kind === 'index') {
    pageData.title = BLOG_TITLE;
    pageData.titleTemplate = false;
    pageData.description = BLOG_DESCRIPTION;
    Object.assign(frontmatter, { title: BLOG_TITLE, description: BLOG_DESCRIPTION, titleTemplate: false, aside: false });
    head.push(jsonLd(blogData(posts)), jsonLd(breadcrumbData([HOME, BLOG])));
    return { title: BLOG_TITLE, description: pageData.description, url: absoluteUrl(BLOG_PATH), type: 'website', image: SITE_SHARE };
  }

  if (kind === 'topic') {
    const topic = topicOf(String(pageData.params?.topic ?? ''));
    if (topic === undefined) return undefined;
    const ofTopic = posts.filter((post) => post.topic === topic.id);
    pageData.title = topic.name;
    pageData.titleTemplate = ':title · Rocket State blog';
    pageData.description = topic.description;
    Object.assign(frontmatter, { title: topic.name, description: topic.description, titleTemplate: ':title · Rocket State blog', aside: false });
    const trail = [HOME, BLOG, { name: topic.name, path: topicPath(topic.id) }];
    head.push(jsonLd(collectionPageData(topic, ofTopic)), jsonLd(breadcrumbData(trail)));
    return { title: `${topic.name}, on the Rocket State blog`, description: topic.description, url: absoluteUrl(topicPath(topic.id)), type: 'website', image: SITE_SHARE };
  }

  const post = posts.find((candidate) => candidate.slug === slugOf(`/${pageData.relativePath}`));
  const topic = topicOf(post?.topic ?? '');
  const author = authorOf(post?.author ?? '');
  if (post === undefined || topic === undefined || author === undefined) return undefined;
  frontmatter.aside = true;
  frontmatter.outline = [2, 3];
  frontmatter.blogArticle = true;
  head.push(['link', { rel: 'alternate', type: 'text/markdown', title: `${post.title} (Markdown)`, href: markdownCopyPath(post.slug) }]);
  if (post.isDraft) head.push(['meta', { name: 'robots', content: 'noindex, nofollow' }]);
  const trail = [HOME, BLOG, { name: topic.name, path: topicPath(topic.id) }, { name: post.title, path: post.url }];
  head.push(jsonLd(blogPostingData(post, author, topic)), jsonLd(breadcrumbData(trail)));
  if (post.faq.length > 0) head.push(jsonLd(faqPageData(post)));
  return articleSocial(post, topic.name);
}

/** What every other page tells a link preview: its own title and description, the site's image. */
export function siteSocial(pageData: PageData, siteDescription: string, url: string | undefined): SocialPage {
  return {
    title: pageData.title === '' ? 'Rocket State' : pageData.title,
    description: pageData.description === '' ? siteDescription : pageData.description,
    ...(url === undefined ? {} : { url }),
    type: 'website',
    image: SITE_SHARE,
  };
}
