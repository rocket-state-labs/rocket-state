import { describe, expect, it } from 'vitest';
import { AUTHORS, type BlogAuthor } from '../docs/.vitepress/theme/blog/authors';
import {
  authorData,
  blogData,
  blogPostingData,
  breadcrumbData,
  collectionPageData,
  faqPageData,
  isoDateTime,
  jsonLdText,
  profilePageData,
  type JsonLd,
} from '../docs/.vitepress/theme/blog/structuredData';
import { TOPICS } from '../docs/.vitepress/theme/blog/topics';
import { makePost } from './helpers/blogPosts';

/**
 * The structured data of the blog's pages (JSON-LD), each built by a pure function from what the
 * page shows. Each is checked against what schema.org's types need and what Google's rich results
 * ask of them (an article's headline, image, dates, author; a breadcrumb's positions; a question's
 * accepted answer), so a change that drops one fails here and not in a search console.
 */
const team = AUTHORS[0];
const agents = TOPICS[0];
const post = makePost({ updated: '2026-12-04' });

/** A property missing, or empty, by name: the shape check of every builder. */
function missing(data: JsonLd, required: string[]): string[] {
  return required.filter((name) => {
    const value = data[name];
    return value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  });
}

function isAbsoluteUrl(value: unknown): boolean {
  return typeof value === 'string' && /^https:\/\/rocket-state\.com\//.test(value);
}

describe('the structured data of an article', () => {
  const data = blogPostingData(post, team, agents);

  it('is a BlogPosting with every property it is meant to carry', () => {
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('BlogPosting');
    const required = [
      'headline',
      'description',
      'datePublished',
      'dateModified',
      'author',
      'publisher',
      'image',
      'mainEntityOfPage',
      'wordCount',
      'keywords',
      'articleSection',
      'inLanguage',
    ];
    expect(missing(data, required)).toEqual([]);
  });

  it('says what the page says: its title, its dates, its topic and its address', () => {
    expect(data).toMatchObject({
      headline: post.title,
      description: post.description,
      datePublished: '2026-12-01T00:00:00+00:00',
      dateModified: '2026-12-04T00:00:00+00:00',
      articleSection: 'Coding agents',
      keywords: 'redux, mcp',
      inLanguage: 'en-US',
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': 'https://rocket-state.com/blog/reading-a-redux-store',
      },
    });
  });

  it('names its share image with its size, and a publisher with a logo', () => {
    expect(data['image']).toEqual({
      '@type': 'ImageObject',
      url: 'https://rocket-state.com/blog/share/reading-a-redux-store.png',
      width: 1200,
      height: 630,
    });
    const publisher = data['publisher'] as JsonLd;
    expect(publisher['@type']).toBe('Organization');
    expect(isAbsoluteUrl((publisher['logo'] as JsonLd)['url'])).toBe(true);
  });

  it('signs the team as an organization and a person as a person, with their role and profiles', () => {
    expect(authorData(team)).toEqual({
      '@type': 'Organization',
      name: 'The Rocket State team',
      url: 'https://rocket-state.com/blog/authors/rocket-state-team',
      sameAs: ['https://github.com/rocket-state-labs/rocket-state'],
    });
    const person: BlogAuthor = {
      id: 'ada',
      name: 'Ada Byron',
      kind: 'person',
      role: 'Maintainer',
      bio: 'Writes the engine.',
      links: [
        { label: 'Site', url: 'https://ada.example' },
        { label: 'GitHub', url: 'https://github.com/ada' },
      ],
    };
    expect(authorData(person)).toEqual({
      '@type': 'Person',
      name: 'Ada Byron',
      url: 'https://rocket-state.com/blog/authors/ada',
      jobTitle: 'Maintainer',
      sameAs: ['https://ada.example', 'https://github.com/ada'],
    });
  });
});

describe('the other structured data of the blog', () => {
  it("describes an author's page as a ProfilePage of the person or the team", () => {
    const older = makePost({ slug: 'older', url: '/blog/older', date: '2026-10-02' });
    const data = profilePageData(team, [post, older]);
    expect(data['@type']).toBe('ProfilePage');
    expect(data).toMatchObject({
      url: 'https://rocket-state.com/blog/authors/rocket-state-team',
      dateCreated: '2026-10-02T00:00:00+00:00',
      dateModified: '2026-12-04T00:00:00+00:00',
    });
    const entity = data['mainEntity'] as JsonLd;
    expect(missing(entity, ['@type', 'name', 'description', 'image', 'sameAs', 'url'])).toEqual([]);
    expect(entity['description']).toBe(team.bio);
    expect((data['hasPart'] as JsonLd[]).map((part) => part['url'])).toEqual([
      'https://rocket-state.com/blog/reading-a-redux-store',
      'https://rocket-state.com/blog/older',
    ]);
  });

  it('writes every date as a moment with its time zone', () => {
    expect(isoDateTime('2026-12-11')).toBe('2026-12-11T00:00:00+00:00');
    const posting = blogPostingData(post, team, agents);
    for (const key of ['datePublished', 'dateModified']) {
      expect(posting[key]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/);
    }
  });

  it('gives every page a trail of numbered steps, each with a full address', () => {
    const data = breadcrumbData([
      { name: 'Rocket State', path: '/' },
      { name: 'Blog', path: '/blog/' },
    ]);
    expect(data['@type']).toBe('BreadcrumbList');
    const items = data['itemListElement'] as JsonLd[];
    expect(items.map((item) => item['position'])).toEqual([1, 2]);
    expect(
      items.every(
        (item) =>
          item['@type'] === 'ListItem' &&
          typeof item['name'] === 'string' &&
          isAbsoluteUrl(item['item']),
      ),
    ).toBe(true);
  });

  it('writes the FAQ word for word, each question with its accepted answer', () => {
    const data = faqPageData(post);
    expect(data['@type']).toBe('FAQPage');
    expect(data['mainEntity']).toEqual([
      {
        '@type': 'Question',
        name: post.faq[0].question,
        acceptedAnswer: { '@type': 'Answer', text: post.faq[0].answer },
      },
    ]);
  });

  it('describes the index as a Blog with its posts', () => {
    const data = blogData([post]);
    expect(data['@type']).toBe('Blog');
    expect(missing(data, ['name', 'url', 'description', 'publisher', 'blogPost'])).toEqual([]);
    const [posting] = data['blogPost'] as JsonLd[];
    expect(posting).toMatchObject({
      '@type': 'BlogPosting',
      headline: post.title,
      url: 'https://rocket-state.com/blog/reading-a-redux-store',
    });
  });

  it('describes a topic as a CollectionPage of its articles, in order', () => {
    const data = collectionPageData(agents, [post]);
    expect(data['@type']).toBe('CollectionPage');
    expect(missing(data, ['name', 'url', 'description', 'mainEntity'])).toEqual([]);
    expect((data['mainEntity'] as JsonLd)['itemListElement']).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        url: 'https://rocket-state.com/blog/reading-a-redux-store',
        name: post.title,
      },
    ]);
  });

  it("can never be closed early by an article's own text", () => {
    const text = jsonLdText(
      blogPostingData(makePost({ title: '</script><script>alert(1)</script>' }), team, agents),
    );
    expect(text).not.toContain('</script>');
    expect(JSON.parse(text)['headline']).toBe('</script><script>alert(1)</script>');
  });
});
