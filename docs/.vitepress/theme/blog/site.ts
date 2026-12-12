/**
 * The blog's fixed facts: where it is, what it is called, and where each article's files are.
 * Every part reads them from here: the pages, the head of each page, the feeds, the structured
 * data, the Markdown copies and the images.
 */
export const SITE_URL = 'https://rocket-state.com';
export const SITE_NAME = 'Rocket State';
export const LANGUAGE = 'en-US';
/** What the site says it is, where a page says nothing of its own. */
export const SITE_DESCRIPTION =
  'State your AI can actually see. Reactive state for React and TypeScript: one command lets a ' +
  'coding agent read what changed, who changed it and what that woke up.';

export const BLOG_PATH = '/blog/';
export const BLOG_TITLE = 'The Rocket State blog';
export const BLOG_DESCRIPTION =
  'How coding agents read the state of a running app, how the Rocket State engine works, what each release adds, and the numbers behind it.';

/** The image the site's own pages share: the home page's closing picture. */
export const SITE_IMAGE = '/og-image.png';
/** A square logo for the publisher in structured data (drawn by `pnpm docs:blog-images`). */
export const PUBLISHER_LOGO = '/blog/share/publisher-logo.png';

export const SHARE_IMAGE_WIDTH = 1200;
export const SHARE_IMAGE_HEIGHT = 630;

/** The image a shared link to the article shows: its cover, title and topic, 1200 by 630. */
export function shareImagePath(slug: string): string {
  return `/blog/share/${slug}.png`;
}

/** The article's cover as a picture file, for its cards (`pnpm docs:blog-images`). */
export function coverPath(slug: string): string {
  return `/blog/covers/${slug}.svg`;
}

/** The article as clean Markdown, for a language model to fetch. */
export function markdownCopyPath(slug: string): string {
  return `/blog/${slug}.md`;
}

export function topicPath(topicId: string): string {
  return `/blog/topics/${topicId}`;
}

/** An author's page: who they are, and every article they wrote. */
export function authorPath(authorId: string): string {
  return `/blog/authors/${authorId}`;
}

export const RSS_FEED_PATH = '/blog/feed.xml';
export const JSON_FEED_PATH = '/blog/feed.json';

/** An address of the site as a full URL on its real domain. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
