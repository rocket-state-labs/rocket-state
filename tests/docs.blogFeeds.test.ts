import { describe, expect, it } from 'vitest';
import { authorOf } from '../docs/.vitepress/theme/blog/authors';
import {
  jsonFeed,
  rfc3339Day,
  rfc822Day,
  rssFeed,
  summaryText,
} from '../docs/.vitepress/theme/blog/feeds';
import { topicOf } from '../docs/.vitepress/theme/blog/topics';
import { makePost } from './helpers/blogPosts';

/**
 * The blog's feeds (`/blog/feed.xml`, RSS 2.0; `/blog/feed.json`, JSON Feed 1.1): written by the
 * production build from the articles it publishes, the same bytes for the same articles.
 */
const older = makePost({
  slug: 'older',
  url: '/blog/older',
  title: 'Older & <wiser>',
  date: '2026-11-02',
  order: 2,
});
const newer = makePost({
  slug: 'newer',
  url: '/blog/newer',
  title: 'Newer',
  date: '2026-12-01',
  updated: '2026-12-08',
  topic: 'engineering',
  order: 1,
});
const context = { posts: [older, newer], authorOf, topicOf };

describe('the RSS feed', () => {
  const xml = rssFeed(context);

  it('is an RSS 2.0 channel that names its own address', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"')).toBe(true);
    expect(xml).toContain(
      '<atom:link href="https://rocket-state.com/blog/feed.xml" rel="self" type="application/rss+xml"/>',
    );
    expect(xml).toContain('<link>https://rocket-state.com/blog/</link>');
  });

  it("lists them in the blog's order, each with its address, its day, its author and its topic", () => {
    expect(xml.indexOf('<title>Newer</title>')).toBeLessThan(xml.indexOf('<title>Older'));
    expect(xml).toContain('<guid isPermaLink="true">https://rocket-state.com/blog/newer</guid>');
    expect(xml).toContain('<pubDate>Tue, 01 Dec 2026 00:00:00 +0000</pubDate>');
    expect(xml).toContain('<dc:creator>The Rocket State team</dc:creator>');
    expect(xml).toContain('<category>Engineering</category>');
  });

  it('escapes what XML would read as markup', () => {
    expect(xml).toContain('<title>Older &amp; &lt;wiser&gt;</title>');
  });

  it('dates itself by the newest change of an article, never by the time of the build', () => {
    expect(xml).toContain(`<lastBuildDate>${rfc822Day('2026-12-08')}</lastBuildDate>`);
    expect(rssFeed(context)).toBe(xml);
  });
});

describe('the JSON feed', () => {
  const feed = JSON.parse(jsonFeed(context)) as Record<string, unknown> & {
    items: Array<Record<string, unknown>>;
  };

  it('is a JSON Feed 1.1 that names its own address', () => {
    expect(feed['version']).toBe('https://jsonfeed.org/version/1.1');
    expect(feed['feed_url']).toBe('https://rocket-state.com/blog/feed.json');
    expect(feed['home_page_url']).toBe('https://rocket-state.com/blog/');
  });

  it('gives each article its address as its id, its dates, its image, its author and its tags', () => {
    expect(feed.items.map((item) => item['id'])).toEqual([
      'https://rocket-state.com/blog/newer',
      'https://rocket-state.com/blog/older',
    ]);
    expect(feed.items[0]).toMatchObject({
      date_published: rfc3339Day('2026-12-01'),
      date_modified: '2026-12-08T00:00:00Z',
      image: 'https://rocket-state.com/blog/share/newer.png',
      authors: [
        { name: 'The Rocket State team', url: 'https://github.com/rocket-state-labs/rocket-state' },
      ],
      tags: ['Engineering', 'redux', 'mcp'],
    });
  });

  it('carries text in every item, as JSON Feed asks: the description, then the takeaways', () => {
    expect(feed.items[0]['content_text']).toBe(summaryText(newer));
    expect(summaryText(newer)).toBe(
      `${newer.description}\n\nKey takeaways:\n${newer.takeaways.map((line) => `- ${line}`).join('\n')}`,
    );
  });

  it('is empty, and still a feed, before the first article', () => {
    expect(JSON.parse(jsonFeed({ ...context, posts: [] })).items).toEqual([]);
    expect(rssFeed({ ...context, posts: [] })).not.toContain('<item>');
  });
});

describe('the fields each feed format requires', () => {
  it('RSS 2.0: a channel with a title, a link and a description; each item a title or description', () => {
    const xml = rssFeed(context);
    const channel = xml.slice(xml.indexOf('<channel>'), xml.indexOf('<item>'));
    for (const field of ['title', 'link', 'description']) {
      expect(channel, field).toMatch(new RegExp(`<${field}>[^<]+</${field}>`));
    }
    const items = xml.split('<item>').slice(1);
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item).toMatch(/<title>[^<]+<\/title>|<description>[^<]+<\/description>/);
    }
  });

  it('JSON Feed 1.1: a version, a title and items; each item an id and its content', () => {
    const feed = JSON.parse(jsonFeed(context)) as Record<string, unknown>;
    expect(typeof feed['version']).toBe('string');
    expect(typeof feed['title']).toBe('string');
    expect(Array.isArray(feed['items'])).toBe(true);
    for (const item of feed['items'] as Array<Record<string, unknown>>) {
      expect(typeof item['id']).toBe('string');
      expect(
        typeof item['content_html'] === 'string' || typeof item['content_text'] === 'string',
      ).toBe(true);
    }
  });
});
