import { describe, expect, it } from 'vitest';
import {
  lastChanged,
  neighboursOf,
  inReadingOrder,
  relatedPosts,
  toBlogPost,
  toDay,
  visiblePosts,
} from '../docs/.vitepress/theme/blog/posts';
import {
  countWords,
  readingMinutes,
  WORDS_PER_MINUTE,
} from '../docs/.vitepress/theme/blog/readingTime';
import { makePost, validFrontmatter } from './helpers/blogPosts';

/** How an article's file becomes what every part of the blog reads, and how long it takes to read. */

describe('reading time and word count', () => {
  it('counts the prose, and leaves the markup out', () => {
    const words = countWords(
      '## A heading {#id}\n\nOne **two** [three](/x) `four`.\n\n<Brand />\n',
    );
    expect(words).toEqual({ prose: 6, code: 0 });
  });

  it('counts a sample apart, and an imported one not at all', () => {
    const words = countWords(
      'Some words.\n\n```ts\nconst one = 1;\n```\n\n<<< @/../recipes/x.ts#snippet\n',
    );
    expect(words).toEqual({ prose: 2, code: 3 });
  });

  it('adds the takeaways and the questions, which the reader reads too', () => {
    expect(countWords('Body text.', ['A takeaway here.', 'A question?']).prose).toBe(7);
  });

  it('gives whole minutes, at least one, with a sample at half weight', () => {
    expect(readingMinutes({ prose: 10, code: 0 })).toBe(1);
    expect(readingMinutes({ prose: WORDS_PER_MINUTE * 6, code: 0 })).toBe(6);
    expect(readingMinutes({ prose: WORDS_PER_MINUTE * 5, code: WORDS_PER_MINUTE * 2 })).toBe(6);
  });
});

describe('an article as the blog reads it', () => {
  it('is made from its file: slug, address, day, takeaways, questions and minutes', () => {
    const post = toBlogPost({
      url: '/blog/reading-a-redux-store',
      frontmatter: {
        ...validFrontmatter(),
        updated: '2026-12-04',
        cover: { variant: 2 },
        draft: true,
      },
      src: '---\ntitle: x\n---\n\nThe body has five words.\n',
    });
    expect(post).toMatchObject({
      slug: 'reading-a-redux-store',
      url: '/blog/reading-a-redux-store',
      date: '2026-12-01',
      updated: '2026-12-04',
      cover: { variant: 2 },
      isDraft: true,
      readingMinutes: 1,
    });
    expect(post.faq).toEqual([
      {
        question: 'Does it run in production?',
        answer: 'No. The session is turned on in development only.',
      },
    ]);
    expect(post.wordCount).toBeGreaterThan(5);
  });

  it('reads a day whether YAML gave a date or a text, and nothing else', () => {
    expect(toDay(new Date('2026-12-11T00:00:00Z'))).toBe('2026-12-11');
    expect(toDay('2026-12-11')).toBe('2026-12-11');
    expect(toDay('11 December 2026')).toBeUndefined();
  });

  it('last changed when it was updated, else when it was published', () => {
    expect(lastChanged(makePost())).toBe('2026-12-01');
    expect(lastChanged(makePost({ updated: '2026-12-09' }))).toBe('2026-12-09');
  });
});

describe('the order and the neighbours of articles', () => {
  const first = makePost({ slug: 'first', date: '2026-11-01', topic: 'engineering', order: 1 });
  const second = makePost({ slug: 'second', date: '2026-11-15', topic: 'ai-coding', order: 2 });
  const third = makePost({ slug: 'third', date: '2026-12-01', topic: 'engineering', order: 3 });
  const draft = makePost({
    slug: 'draft',
    date: '2026-12-10',
    topic: 'engineering',
    isDraft: true,
  });

  it('lists them in the order the articles file gives, the dates deciding nothing', () => {
    expect(inReadingOrder([third, first, second]).map((post) => post.slug)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('puts an article without an order after those with one, by title', () => {
    const zebra = makePost({ slug: 'zebra', title: 'Zebra' });
    const apple = makePost({ slug: 'apple', title: 'Apple' });
    expect(inReadingOrder([zebra, third, apple]).map((post) => post.slug)).toEqual([
      'third',
      'apple',
      'zebra',
    ]);
  });

  it('leaves a draft out of a production build, and shows it on the dev server', () => {
    expect(visiblePosts([first, draft], { includeDrafts: false }).map((post) => post.slug)).toEqual(
      ['first'],
    );
    expect(visiblePosts([first, draft], { includeDrafts: true }).map((post) => post.slug)).toEqual([
      'first',
      'draft',
    ]);
  });

  it('relates the articles of the same topic, and not the article itself', () => {
    expect(relatedPosts(first, [first, second, third]).map((post) => post.slug)).toEqual(['third']);
  });

  it("names the article before and after, in the blog's order", () => {
    const { previous, next } = neighboursOf(second, [first, second, third]);
    expect([previous?.slug, next?.slug]).toEqual(['first', 'third']);
    expect(neighboursOf(third, [first, second, third]).next).toBeUndefined();
  });
});
