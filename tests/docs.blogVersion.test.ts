import { afterEach, describe, expect, it } from 'vitest';
import { blogExclusions, blogNavItem } from '../docs/.vitepress/blogVersion';
import { readDocsVersion } from '../docs/.vitepress/docsVersion';
import { socialHead, SINGLE_TAGS } from '../docs/.vitepress/socialHead';

/**
 * The blog is not versioned: only the newest build of the docs has `/blog/`. A build of an older
 * version (the variables `build-versions.mjs` hands it) leaves every blog file out and points its
 * "Blog" link at the site's root. And every page tells a link preview about itself once.
 */
const savedEnvironment = { ...process.env };
afterEach(() => {
  process.env = { ...savedEnvironment };
});

const files = [
  {
    slug: 'published',
    relativePath: 'blog/published.md',
    topic: 'ai-coding',
    author: 'rocket-state-team',
    isDraft: false,
  },
  {
    slug: 'draft',
    relativePath: 'blog/draft.md',
    topic: 'ai-coding',
    author: 'rocket-state-team',
    isDraft: true,
  },
];

describe('the blog in a versioned build of the docs', () => {
  it('is in the newest build, at the root, its link inside the site', () => {
    delete process.env.DOCS_VERSION_PATH;
    const newest = readDocsVersion();
    expect(blogNavItem(newest)).toEqual({ text: 'Blog', link: '/blog/', activeMatch: '^/blog/' });
    expect(blogExclusions(newest, files, { includeDrafts: false })).toEqual(['blog/draft.md']);
    expect(blogExclusions(newest, files, { includeDrafts: true })).toEqual([]);
  });

  it('is left out of an older version, whose link leads to the blog at the root', () => {
    process.env.DOCS_VERSION_PATH = 'v/1/';
    process.env.DOCS_VERSION = '1.4';
    const older = readDocsVersion();
    expect(older.isLatest).toBe(false);
    expect(blogExclusions(older, files, { includeDrafts: true })).toEqual(['blog/**']);
    expect(blogNavItem(older)).toEqual({
      text: 'Blog',
      link: 'https://rocket-state.com/blog/',
      target: '_self',
      rel: 'noopener',
      noIcon: true,
    });
  });
});

describe('what a page tells a link preview', () => {
  const article = socialHead({
    title: 'A title',
    description: 'A description.',
    url: 'https://rocket-state.com/blog/a',
    type: 'article',
    image: {
      url: 'https://rocket-state.com/blog/share/a.png',
      width: 1200,
      height: 630,
      alt: 'A title',
    },
    article: {
      publishedTime: '2026-12-01',
      modifiedTime: '2026-12-02',
      section: 'AI coding',
      tags: ['one', 'two'],
    },
  });
  // What the site's own head gives every page (`config.ts`), beside a page's own tags
  const siteWide = ['og:site_name', 'twitter:card'];
  const keys = [
    ...siteWide,
    ...article.map(([, attributes]) => String(attributes.property ?? attributes.name)),
  ];

  it('carries each tag once, the article tags as many as it has keywords', () => {
    for (const key of SINGLE_TAGS) {
      expect(keys.filter((other) => other === key).length, key).toBeLessThanOrEqual(1);
    }
    expect(keys.filter((key) => key === 'article:tag')).toHaveLength(2);
  });

  it('gives an article everything a preview and a search engine read', () => {
    for (const key of [
      'og:type',
      'og:title',
      'og:description',
      'og:url',
      'og:image',
      'og:image:width',
      'og:image:height',
      'og:image:alt',
      'twitter:title',
      'twitter:description',
      'twitter:image',
      'twitter:image:alt',
      'article:published_time',
      'article:modified_time',
      'article:section',
    ]) {
      expect(keys).toContain(key);
    }
  });

  it('gives an older version no address of its own', () => {
    const page = socialHead({
      title: 'T',
      description: 'D',
      type: 'website',
      image: { url: 'https://rocket-state.com/og-image.png', width: 1200, height: 630, alt: 'A' },
    });
    expect(page.some(([, attributes]) => attributes.property === 'og:url')).toBe(false);
    expect(page.some(([, attributes]) => String(attributes.property).startsWith('article:'))).toBe(
      false,
    );
  });
});
