import { describe, expect, it } from 'vitest';
import { AUTHORS, initialsOf } from '../docs/.vitepress/theme/blog/authors';
import { checkArticle, checkOrders } from '../docs/.vitepress/theme/blog/contract';
import { TOPICS } from '../docs/.vitepress/theme/blog/topics';
import { listArticleFiles, withArticles } from '../docs/.vitepress/theme/blog/blogFiles';
import { articleSource, validFrontmatter } from './helpers/blogPosts';

/**
 * The contract an article of the blog is written against (`theme/blog/contract.ts`), which
 * `pnpm docs:check` holds every article to. Each breach is named in a sentence a writer can act on.
 */
const components = new Set(['BlogFigure', 'LiveStage', 'Brand']);

function check(frontmatter: Record<string, unknown>, body?: string, lines?: string[]): string[] {
  const plainLines = lines ?? [
    `topic: ${String(frontmatter.topic)}`,
    `author: ${String(frontmatter.author)}`,
    ...(frontmatter.draft === true ? ['draft: true'] : []),
  ];
  return checkArticle({
    slug: 'reading-a-redux-store',
    frontmatter,
    source: articleSource(plainLines, body),
    components,
  });
}

describe('the contract of a blog article', () => {
  it('passes an article that keeps it', () => {
    expect(check(validFrontmatter())).toEqual([]);
  });

  it('takes the date quoted as well as unquoted, and a draft mark', () => {
    expect(
      check({ ...validFrontmatter(), date: '2026-12-01', updated: '2026-12-05', draft: true }),
    ).toEqual([]);
  });

  it('names a missing title, description, date, author and topic', () => {
    const problems = check({ takeaways: validFrontmatter().takeaways }, undefined, ['topic: ']);
    expect(problems.join('\n')).toMatch(/`title` is missing/);
    expect(problems.join('\n')).toMatch(/`description` is missing/);
    expect(problems.join('\n')).toMatch(/`date` must be the day/);
    expect(problems.join('\n')).toMatch(/`author` must be one of the ids .*rocket-state-team/);
    expect(problems.join('\n')).toMatch(/`topic` must be one of the ids .*ai-coding/);
  });

  it('keeps a title to 60 characters and a description to 110 to 160', () => {
    const problems = check({
      ...validFrontmatter(),
      title: 'x'.repeat(61),
      description: 'Too short.',
    });
    expect(problems).toContain(
      '`title` is 61 characters: keep it to 60 or fewer, so search results show it whole',
    );
    expect(problems.some((problem) => problem.startsWith('`description` is 10 characters'))).toBe(
      true,
    );
  });

  it('wants an update no earlier than the first publication', () => {
    expect(check({ ...validFrontmatter(), updated: '2026-11-01' })).toEqual([
      '`updated` is before `date`',
    ]);
  });

  it('wants three to five takeaways, each a whole sentence', () => {
    expect(
      check({
        ...validFrontmatter(),
        takeaways: ['One claim that stands on its own, with a full stop.'],
      }),
    ).toEqual(['`takeaways` must be a list of 3 to 5 sentences']);
    const unfinished = [
      ...(validFrontmatter().takeaways as string[]).slice(0, 2),
      'no full stop at the end of this one',
    ];
    expect(check({ ...validFrontmatter(), takeaways: unfinished })).toEqual([
      'takeaway 3 must be one complete sentence of 40 to 240 characters, ending with a full stop',
    ]);
  });

  it('wants each question of the FAQ to be a question, and each answer plain text', () => {
    const faq = [{ question: 'A statement.', answer: 'See [the docs](/agent/).' }];
    expect(check({ ...validFrontmatter(), faq })).toEqual([
      'faq 1: `question` must be a question, ending with "?"',
      'faq 1: `answer` must be plain text (no Markdown, no HTML): it is also the structured data',
    ]);
  });

  it('takes a cover variant or a registered component, and nothing else', () => {
    expect(check({ ...validFrontmatter(), cover: { variant: 3 } })).toEqual([]);
    expect(check({ ...validFrontmatter(), cover: { component: 'Brand' } })).toEqual([]);
    for (const cover of [
      { variant: 0 },
      { component: 'Unknown' },
      { variant: 2, component: 'Brand' },
    ]) {
      expect(check({ ...validFrontmatter(), cover })).toHaveLength(1);
    }
  });

  it('takes an order from 1 up, and each order once', () => {
    expect(check({ ...validFrontmatter(), order: 3 })).toEqual([]);
    expect(check({ ...validFrontmatter(), order: 0 })).toHaveLength(1);
    expect(check({ ...validFrontmatter(), order: 1.5 })).toHaveLength(1);
    expect(checkOrders([{ slug: 'a', order: 1 }, { slug: 'b' }, { slug: 'c', order: 1 }])).toEqual([
      { slug: 'c', problem: "`order: 1` is also a's: each order is one article's" },
    ]);
  });

  it('names a field that is not part of the contract', () => {
    expect(check({ ...validFrontmatter(), tags: ['x'] })[0]).toMatch(
      /^`tags` is not a field of an article/,
    );
  });

  it('refuses a title in the body and a heading that skips a level', () => {
    expect(check(validFrontmatter(), '# Title\n\n## A\n\n#### Too deep\n')).toEqual([
      'the body has a `# ` heading: the title is drawn from `title`, start at `##`',
      'the heading "#### Too deep" skips a level after h2',
    ]);
  });

  it('wants a caption on every figure', () => {
    expect(
      check(validFrontmatter(), '<BlogFigure wide>\n  <LiveStage />\n</BlogFigure>\n'),
    ).toEqual(['a <BlogFigure> needs caption="..." on its first line']);
  });

  it('wants the topic and the draft mark on plain lines, which the configuration reads', () => {
    expect(
      check({ ...validFrontmatter(), draft: true }, undefined, [
        'topic: ai-coding',
        'author: rocket-state-team',
      ]),
    ).toEqual(['`draft` must be written on one line: `draft: true`']);
    expect(
      check(validFrontmatter(), undefined, ['topic:', '  ai-coding', 'author: rocket-state-team']),
    ).toEqual(['`topic` must be written on one line: `topic: <id>`']);
  });

  it('wants the file named after its slug', () => {
    const problems = checkArticle({
      slug: 'Not_A_Slug',
      frontmatter: validFrontmatter(),
      source: articleSource(['topic: ai-coding', 'author: rocket-state-team']),
      components,
    });
    expect(problems).toEqual([
      'the file name must be the slug: lowercase words and hyphens, ending in .md',
    ]);
  });
});

describe('the articles as the configuration reads them, before any page is', () => {
  it('finds the sample article, its topic, and that it is a draft', () => {
    const files = listArticleFiles(new URL('../docs/', import.meta.url).pathname);
    expect(files).toContainEqual({
      slug: 'the-sample-article',
      relativePath: 'blog/the-sample-article.md',
      topic: 'ai-coding',
      author: 'rocket-state-team',
      isDraft: true,
    });
  });

  it('makes a topic page only for a topic with an article this build shows', () => {
    const files = [
      { slug: 'a', relativePath: 'blog/a.md', topic: 'engineering', author: 'ada', isDraft: false },
      { slug: 'b', relativePath: 'blog/b.md', topic: 'ai-coding', author: 'grace', isDraft: true },
    ];
    const ids = ['ai-coding', 'integrations', 'engineering'];
    expect(withArticles(files, ids, 'topic', { includeDrafts: false })).toEqual(['engineering']);
    expect(withArticles(files, ids, 'topic', { includeDrafts: true })).toEqual([
      'ai-coding',
      'engineering',
    ]);
    expect(withArticles(files, ['grace', 'ada'], 'author', { includeDrafts: false })).toEqual([
      'ada',
    ]);
  });
});

describe('the topics and the authors', () => {
  it('give each topic an address of its own and a description a search result shows whole', () => {
    expect(new Set(TOPICS.map((topic) => topic.id)).size).toBe(TOPICS.length);
    for (const topic of TOPICS) {
      expect(topic.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(topic.description.length, topic.id).toBeGreaterThanOrEqual(110);
      expect(topic.description.length, topic.id).toBeLessThanOrEqual(160);
      expect(topic.nextPages.length, topic.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('give every author an id of their own, a bio, and a person a role', () => {
    expect(AUTHORS.map((author) => author.id)).toContain('rocket-state-team');
    expect(new Set(AUTHORS.map((author) => author.id)).size).toBe(AUTHORS.length);
    for (const author of AUTHORS) {
      expect(author.bio, author.id).not.toBe('');
      if (author.kind === 'person') expect(author.role, author.id).toBeDefined();
    }
  });

  it('draw a person without a portrait by their initials', () => {
    expect(initialsOf('Ada Byron')).toBe('AB');
    expect(initialsOf('Grace Brewster Murray Hopper')).toBe('GH');
    expect(initialsOf('Plato')).toBe('P');
  });
});
