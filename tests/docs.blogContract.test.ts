import { describe, expect, it } from 'vitest';
import { checkArticle } from '../docs/.vitepress/theme/blog/contract';
import { listArticleFiles, topicsWithArticles } from '../docs/.vitepress/theme/blog/blogFiles';
import { articleSource, validFrontmatter } from './helpers/blogPosts';

/**
 * The contract an article of the blog is written against (`theme/blog/contract.ts`), which
 * `pnpm docs:check` holds every article to. Each breach is named in a sentence a writer can act on.
 */
const components = new Set(['BlogFigure', 'LiveStage', 'Brand']);

function check(frontmatter: Record<string, unknown>, body?: string, lines?: string[]): string[] {
  const plainLines = lines ?? [
    `topic: ${String(frontmatter.topic)}`,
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
    expect(problems.join('\n')).toMatch(/`topic` must be one of the ids .*agents/);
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
    expect(check({ ...validFrontmatter(), draft: true }, undefined, ['topic: agents'])).toEqual([
      '`draft` must be written on one line: `draft: true`',
    ]);
    expect(check(validFrontmatter(), undefined, ['topic:', '  agents'])).toEqual([
      '`topic` must be written on one line: `topic: <id>`',
    ]);
  });

  it('wants the file named after its slug', () => {
    const problems = checkArticle({
      slug: 'Not_A_Slug',
      frontmatter: validFrontmatter(),
      source: articleSource(['topic: agents']),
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
      topic: 'agents',
      isDraft: true,
    });
  });

  it('makes a topic page only for a topic with an article this build shows', () => {
    const files = [
      { slug: 'a', relativePath: 'blog/a.md', topic: 'engine', isDraft: false },
      { slug: 'b', relativePath: 'blog/b.md', topic: 'agents', isDraft: true },
    ];
    const ids = ['agents', 'state-libraries', 'engine'];
    expect(topicsWithArticles(files, ids, { includeDrafts: false })).toEqual(['engine']);
    expect(topicsWithArticles(files, ids, { includeDrafts: true })).toEqual(['agents', 'engine']);
  });
});
