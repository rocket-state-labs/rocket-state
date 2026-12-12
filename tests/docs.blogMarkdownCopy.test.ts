import { describe, expect, it } from 'vitest';
import { cleanBody, pageToMarkdown, readRegion } from '../docs/.vitepress/pageMarkdown';
import { AUTHORS } from '../docs/.vitepress/theme/blog/authors';
import { markdownCopy } from '../docs/.vitepress/theme/blog/markdownCopy';
import { TOPICS } from '../docs/.vitepress/theme/blog/topics';
import { makePost } from './helpers/blogPosts';

/**
 * A page of the site as clean Markdown (`pageToMarkdown`), and an article's copy at
 * `/blog/<slug>.md` (`markdownCopy`): the facts first, the takeaways, the body with nothing only a
 * browser can show, and the questions.
 */
const noSnippets = () => undefined;

describe('the Markdown copy of an article', () => {
  const copy = markdownCopy({
    post: makePost({ updated: '2026-12-04' }),
    author: AUTHORS[0],
    topic: TOPICS[0],
    source: '---\ntitle: x\n---\n\nThe first paragraph.\n\n## A section {#a-section}\n\nMore.\n',
    readSnippet: noSnippets,
  });

  it('opens with the title, the description, the addresses, the dates, the author and the topic', () => {
    expect(copy.split('\n').slice(0, 12)).toEqual([
      '# Reading a Redux store from a coding agent',
      '',
      '> How an agent reads what every dispatched action did to a Redux store.',
      '',
      '- Address: https://rocket-state.com/blog/reading-a-redux-store',
      '- Markdown: https://rocket-state.com/blog/reading-a-redux-store.md',
      '- Published: 2026-12-01',
      '- Updated: 2026-12-04',
      '- Author: [The Rocket State team](https://rocket-state.com/blog/authors/rocket-state-team)',
      '- Topic: Coding agents',
      '- Keywords: redux, mcp',
      '',
    ]);
  });

  it('gives the takeaways, then the body, then the questions, then the page it was written from', () => {
    const order = [
      '## Key takeaways',
      '- An agent reads what each action changed.',
      'The first paragraph.',
      '## A section',
      '## Questions people ask',
      '### Does it run in production?',
      'The page this copy was written from: https://rocket-state.com/blog/reading-a-redux-store',
    ];
    const places = order.map((line) => copy.indexOf(line));
    expect(places.every((place) => place >= 0)).toBe(true);
    expect([...places].sort((one, other) => one - other)).toEqual(places);
  });
});

describe('any page of the site as Markdown', () => {
  it('writes a docs page from its own source: one title, its description, its body', () => {
    const source = [
      '---',
      'title: Install',
      'description: One package, every entry point.',
      '---',
      '',
      '# Install',
      '',
      '<p class="lede">What you will be able to do.</p>',
      '',
      '<EntryPoints />',
      '',
      '## With npm {#npm}',
      '',
      'Run it.',
    ].join('\n');
    const copy = pageToMarkdown({
      url: '/learn/install',
      title: 'Install',
      description: 'One package, every entry point.',
      source,
      readSnippet: noSnippets,
    });
    expect(copy).toBe(
      [
        '# Install',
        '',
        '> One package, every entry point.',
        '',
        'What you will be able to do.',
        '',
        '## With npm',
        '',
        'Run it.',
        '',
        '---',
        '',
        'The page this copy was written from: https://rocket-state.com/learn/install',
        '',
      ].join('\n'),
    );
  });
});

describe('the body of the copy', () => {
  const clean = (
    body: string,
    readSnippet: (path: string, region?: string) => string | undefined = noSnippets,
  ) => cleanBody(body, '/blog/x', readSnippet);

  it("makes the site's links absolute and drops the heading ids", () => {
    expect(clean('## Why {#why}\n\nSee [the loop](/agent/loop#status).')).toBe(
      '## Why\n\nSee [the loop](https://rocket-state.com/agent/loop#status).',
    );
  });

  it('writes a figure as its caption, and leaves out what it wraps', () => {
    const body =
      'Before.\n\n<BlogFigure caption="One write, and what it woke." wide>\n  <LiveStage chapter="why" />\n</BlogFigure>\n\nAfter.';
    expect(clean(body)).toBe(
      'Before.\n\n*Figure: One write, and what it woke.* ([shown on the page](https://rocket-state.com/blog/x))\n\nAfter.',
    );
  });

  it('leaves out a component nobody renders, and gives a renderer each component it meets', () => {
    expect(clean('<BenchRaces :tests="[]" />\n\nIt adds <AddedSize /> of gzip.')).toBe(
      'It adds  of gzip.',
    );
    const seen: string[] = [];
    const renderer = {
      block: (
        name: string,
        attributes: Record<string, string>,
        inner: string,
        again: (markdown: string) => string,
      ) => {
        seen.push(`${name} ${JSON.stringify(attributes)}`);
        return name === 'Wrap' ? again(inner) : `| a table of ${attributes.tests} |`;
      },
      inline: (name: string, attributes: Record<string, string>) =>
        name === 'AddedSize' ? `5 kB${attributes.smaller === 'true' ? ' (fewer)' : ''}` : undefined,
    };
    const body =
      '<BenchRaces :tests="[[\'a\', \'b\']]"\n/>\n\n<Wrap title="x">\n\nIt adds <AddedSize smaller />.\n\n<Wrap>\nInner [link](/agent/).\n</Wrap>\n</Wrap>';
    expect(cleanBody(body, '/x', noSnippets, renderer)).toBe(
      "| a table of [['a', 'b']] |\n\nIt adds 5 kB (fewer).\n\nInner [link](https://rocket-state.com/agent/).",
    );
    expect(seen).toEqual([
      'BenchRaces {"tests":"[[\'a\', \'b\']]"}',
      'Wrap {"title":"x"}',
      'Wrap {}',
    ]);
  });

  it('writes a named slot of a component as its label', () => {
    expect(clean('<template #why>\n\nBecause.\n\n</template>')).toBe('**Why**\n\nBecause.');
  });

  it('writes an imported sample as its code, in a fence of its language', () => {
    const read = (path: string, region?: string) =>
      path === '../recipes/x.ts' && region === 'snippet' ? 'const one = 1;\n' : undefined;
    expect(clean('<<< @/../recipes/x.ts#snippet', read)).toBe('```ts\nconst one = 1;\n```');
  });

  it("keeps a code group's samples and drops the group and the tabs' names", () => {
    expect(clean('::: code-group\n\n```sh [npm]\nnpm i rocket-state\n```\n\n:::')).toBe(
      '```sh\nnpm i rocket-state\n```',
    );
  });

  it('makes a callout a quote with its title, and leaves code inside a fence as it is', () => {
    expect(clean('::: tip Read this\nA rule.\n:::')).toBe('> **Read this**\n>\n> A rule.');
    expect(clean('```html\n<Brand />\n[x](/y)\n```')).toBe('```html\n<Brand />\n[x](/y)\n```');
  });

  it('reads a region of a file as VitePress imports one', () => {
    const file =
      'before\n  // #region snippet\n  const one = 1;\n    nested();\n  // #endregion snippet\nafter';
    expect(readRegion(file, 'snippet')).toBe('const one = 1;\n  nested();');
    expect(readRegion(file, undefined)).toBe(file);
  });
});
