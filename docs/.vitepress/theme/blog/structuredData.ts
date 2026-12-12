import type { BlogAuthor } from './authors.ts';
import type { BlogPost } from './posts.ts';
import { lastChanged, inReadingOrder } from './posts.ts';
import {
  absoluteUrl,
  authorPath,
  BLOG_DESCRIPTION,
  BLOG_PATH,
  BLOG_TITLE,
  LANGUAGE,
  PUBLISHER_LOGO,
  shareImagePath,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  SITE_NAME,
  SITE_URL,
  topicPath,
} from './site.ts';
import type { BlogTopic } from './topics.ts';

/**
 * The structured data (schema.org, as JSON-LD) of the blog's pages: what a search engine or a
 * language model is told a page is. Each is built from the same `BlogPost` the page is drawn
 * from, so what a crawler is told is what a reader sees. Each builder is pure and tested
 * (`tests/docs.blogStructuredData.test.ts`), shape and required properties included.
 */
export type JsonLd = Record<string, unknown>;

const CONTEXT = 'https://schema.org';

/** A day as a moment with its time zone (ISO 8601, UTC), as Google asks an article's dates to be. */
export function isoDateTime(day: string): string {
  return `${day}T00:00:00+00:00`;
}

export function publisher(): JsonLd {
  return {
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: { '@type': 'ImageObject', url: absoluteUrl(PUBLISHER_LOGO), width: 512, height: 512 },
  };
}

/**
 * The author as schema.org has them: a person, or the team as an organization. Their `url` is
 * their page on the blog, and their own profiles are `sameAs`.
 */
export function authorData(author: BlogAuthor): JsonLd {
  return {
    '@type': author.kind === 'person' ? 'Person' : 'Organization',
    name: author.name,
    url: absoluteUrl(authorPath(author.id)),
    ...(author.kind === 'person' && author.role !== undefined ? { jobTitle: author.role } : {}),
    ...(author.links.length > 0 ? { sameAs: author.links.map((link) => link.url) } : {}),
  };
}

export function blogPostingData(post: BlogPost, author: BlogAuthor, topic: BlogTopic): JsonLd {
  const url = absoluteUrl(post.url);
  return {
    '@context': CONTEXT,
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: isoDateTime(post.date),
    dateModified: isoDateTime(lastChanged(post)),
    author: authorData(author),
    publisher: publisher(),
    image: {
      '@type': 'ImageObject',
      url: absoluteUrl(shareImagePath(post.slug)),
      width: SHARE_IMAGE_WIDTH,
      height: SHARE_IMAGE_HEIGHT,
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    wordCount: post.wordCount,
    keywords: post.keywords.join(', '),
    articleSection: topic.name,
    inLanguage: LANGUAGE,
    isPartOf: { '@type': 'Blog', '@id': absoluteUrl(BLOG_PATH), name: BLOG_TITLE },
  };
}

/** The trail above a page, from the site's root: Blog, then the topic, then the article. */
export function breadcrumbData(trail: Array<{ name: string; path: string }>): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((step, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: step.name,
      item: absoluteUrl(step.path),
    })),
  };
}

/** The questions an article answers at its end, word for word as the page shows them. */
export function faqPageData(post: BlogPost): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    url: absoluteUrl(post.url),
    mainEntity: post.faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

function postingSummary(post: BlogPost): JsonLd {
  return {
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    url: absoluteUrl(post.url),
    datePublished: isoDateTime(post.date),
    dateModified: isoDateTime(lastChanged(post)),
    image: absoluteUrl(shareImagePath(post.slug)),
  };
}

/** The index: the blog, and its articles. */
export function blogData(posts: BlogPost[]): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'Blog',
    '@id': absoluteUrl(BLOG_PATH),
    url: absoluteUrl(BLOG_PATH),
    name: BLOG_TITLE,
    description: BLOG_DESCRIPTION,
    inLanguage: LANGUAGE,
    publisher: publisher(),
    blogPost: posts.map(postingSummary),
  };
}

/** A topic's page: a collection of the articles of one topic, in order. */
export function collectionPageData(topic: BlogTopic, posts: BlogPost[]): JsonLd {
  const url = absoluteUrl(topicPath(topic.id));
  return {
    '@context': CONTEXT,
    '@type': 'CollectionPage',
    '@id': url,
    url,
    name: topic.name,
    description: topic.description,
    inLanguage: LANGUAGE,
    isPartOf: { '@type': 'Blog', '@id': absoluteUrl(BLOG_PATH), name: BLOG_TITLE },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: posts.map((post, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: absoluteUrl(post.url),
        name: post.title,
      })),
    },
  };
}

/**
 * An author's page: a ProfilePage whose main entity is the person or the team, with what the page
 * shows (their bio, their picture, their profiles) and the dates of their first and latest article.
 */
export function profilePageData(author: BlogAuthor, posts: BlogPost[]): JsonLd {
  const ordered = inReadingOrder(posts);
  const first = [...posts].sort((one, other) => one.date.localeCompare(other.date))[0];
  const latest = ordered.map(lastChanged).sort().reverse()[0];
  const image = author.portrait ?? PUBLISHER_LOGO;
  return {
    '@context': CONTEXT,
    '@type': 'ProfilePage',
    url: absoluteUrl(authorPath(author.id)),
    ...(first === undefined ? {} : { dateCreated: isoDateTime(first.date) }),
    ...(latest === undefined ? {} : { dateModified: isoDateTime(latest) }),
    mainEntity: {
      ...authorData(author),
      description: author.bio,
      image: absoluteUrl(image),
    },
    hasPart: ordered.map(postingSummary),
  };
}

/**
 * The text of a `<script type="application/ld+json">`. A `<` is written as its escape, so no
 * text of an article can ever close the script early.
 */
export function jsonLdText(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
