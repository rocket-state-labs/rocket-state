import type { HeadConfig } from 'vitepress';

/**
 * What a page tells a link preview and a search engine about itself, beyond its `<title>` and
 * meta description (which VitePress writes): Open Graph and the Twitter card. Every page gets each
 * of these once and only once, from here (`config.ts` gives no page a second copy):
 * `tests/docs.blogHead.test.ts` holds that, and the production build is read for it too.
 */
export interface SocialPage {
  title: string;
  description: string;
  /** The page's address on the real domain; none on an older version, which is not indexed. */
  url?: string;
  type: 'website' | 'article';
  image: { url: string; width: number; height: number; alt: string };
  /** An article's dates, topic and keywords. */
  article?: { publishedTime: string; modifiedTime: string; section: string; tags: string[] };
}

function meta(attribute: 'property' | 'name', key: string, content: string): HeadConfig {
  return ['meta', { [attribute]: key, content }];
}

export function socialHead(page: SocialPage): HeadConfig[] {
  const head: HeadConfig[] = [
    meta('property', 'og:type', page.type),
    meta('property', 'og:locale', 'en_US'),
    meta('property', 'og:title', page.title),
    meta('property', 'og:description', page.description),
    ...(page.url === undefined ? [] : [meta('property', 'og:url', page.url)]),
    meta('property', 'og:image', page.image.url),
    meta('property', 'og:image:width', String(page.image.width)),
    meta('property', 'og:image:height', String(page.image.height)),
    meta('property', 'og:image:alt', page.image.alt),
    meta('name', 'twitter:title', page.title),
    meta('name', 'twitter:description', page.description),
    meta('name', 'twitter:image', page.image.url),
    meta('name', 'twitter:image:alt', page.image.alt),
  ];
  if (page.article !== undefined) {
    head.push(
      meta('property', 'article:published_time', page.article.publishedTime),
      meta('property', 'article:modified_time', page.article.modifiedTime),
      meta('property', 'article:section', page.article.section),
      ...page.article.tags.map((tag) => meta('property', 'article:tag', tag)),
    );
  }
  return head;
}

/** The tags every page carries exactly once (the site's `head` adds `og:site_name` and `twitter:card`). */
export const REQUIRED_TAGS = [
  'og:type',
  'og:locale',
  'og:title',
  'og:description',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'og:site_name',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
];

/** The keys of the tags a page may carry once only, for the tests and the check of a build. */
export const SINGLE_TAGS = [
  'og:type',
  'og:locale',
  'og:title',
  'og:description',
  'og:url',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'og:site_name',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
  'article:published_time',
  'article:modified_time',
  'article:section',
];
