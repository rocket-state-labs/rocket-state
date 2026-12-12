import type { BlogAuthor } from './authors.ts';
import type { BlogPost } from './posts.ts';
import { lastChanged, inReadingOrder } from './posts.ts';
import {
  absoluteUrl,
  BLOG_DESCRIPTION,
  BLOG_PATH,
  BLOG_TITLE,
  JSON_FEED_PATH,
  LANGUAGE,
  RSS_FEED_PATH,
  shareImagePath,
} from './site.ts';
import type { BlogTopic } from './topics.ts';

/**
 * The blog's two feeds, written by the production build (`/blog/feed.xml`, RSS 2.0, and
 * `/blog/feed.json`, JSON Feed 1.1) from the published articles only. Each is a pure function of
 * the articles, so a build of the same articles writes the same bytes: its dates are the
 * articles' own, never the time of the build.
 */
export interface FeedContext {
  posts: BlogPost[];
  authorOf: (id: string) => BlogAuthor | undefined;
  topicOf: (id: string) => BlogTopic | undefined;
}

/** A day as RSS writes dates (RFC 822), at midnight UTC. */
export function rfc822Day(day: string): string {
  return new Date(`${day}T00:00:00Z`).toUTCString().replace('GMT', '+0000');
}

/** A day as JSON Feed writes dates (RFC 3339), at midnight UTC. */
export function rfc3339Day(day: string): string {
  return `${day}T00:00:00Z`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** What an entry says: its description, then its takeaways, each a claim of its own. */
export function summaryText(post: BlogPost): string {
  const takeaways = post.takeaways.map((takeaway) => `- ${takeaway}`).join('\n');
  return takeaways === '' ? post.description : `${post.description}\n\nKey takeaways:\n${takeaways}`;
}

function newestChange(posts: BlogPost[]): string | undefined {
  return posts.map(lastChanged).sort().reverse()[0];
}

export function rssFeed({ posts, authorOf, topicOf }: FeedContext): string {
  const ordered = inReadingOrder(posts);
  const newest = newestChange(ordered);
  const items = ordered.map((post) => {
    const url = absoluteUrl(post.url);
    const lines = [
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      `<description>${escapeXml(summaryText(post))}</description>`,
      `<pubDate>${rfc822Day(post.date)}</pubDate>`,
      `<dc:creator>${escapeXml(authorOf(post.author)?.name ?? post.author)}</dc:creator>`,
      `<category>${escapeXml(topicOf(post.topic)?.name ?? post.topic)}</category>`,
    ];
    return `    <item>\n${lines.map((line) => `      ${line}`).join('\n')}\n    </item>`;
  });
  const channel = [
    `<title>${escapeXml(BLOG_TITLE)}</title>`,
    `<link>${absoluteUrl(BLOG_PATH)}</link>`,
    `<description>${escapeXml(BLOG_DESCRIPTION)}</description>`,
    `<language>${LANGUAGE.toLowerCase()}</language>`,
    `<atom:link href="${absoluteUrl(RSS_FEED_PATH)}" rel="self" type="application/rss+xml"/>`,
    ...(newest === undefined ? [] : [`<lastBuildDate>${rfc822Day(newest)}</lastBuildDate>`]),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    ...channel.map((line) => `    ${line}`),
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function jsonFeed({ posts, authorOf, topicOf }: FeedContext): string {
  const items = inReadingOrder(posts).map((post) => {
    const author = authorOf(post.author);
    return {
      id: absoluteUrl(post.url),
      url: absoluteUrl(post.url),
      title: post.title,
      summary: post.description,
      content_text: summaryText(post),
      image: absoluteUrl(shareImagePath(post.slug)),
      date_published: rfc3339Day(post.date),
      date_modified: rfc3339Day(lastChanged(post)),
      authors: [
        {
          name: author?.name ?? post.author,
          ...(author?.links[0] === undefined ? {} : { url: author.links[0].url }),
        },
      ],
      tags: [topicOf(post.topic)?.name ?? post.topic, ...post.keywords],
      language: LANGUAGE,
    };
  });
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: BLOG_TITLE,
    home_page_url: absoluteUrl(BLOG_PATH),
    feed_url: absoluteUrl(JSON_FEED_PATH),
    description: BLOG_DESCRIPTION,
    language: LANGUAGE,
    items,
  };
  return `${JSON.stringify(feed, null, 2)}\n`;
}
