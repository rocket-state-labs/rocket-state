import type { BlogPost } from '../../docs/.vitepress/theme/blog/posts';

/** An article as the blog's parts see it, with whatever a test changes. */
export function makePost(changes: Partial<BlogPost> = {}): BlogPost {
  return {
    slug: 'reading-a-redux-store',
    url: '/blog/reading-a-redux-store',
    title: 'Reading a Redux store from a coding agent',
    description: 'How an agent reads what every dispatched action did to a Redux store.',
    date: '2026-12-01',
    author: 'rocket-state-team',
    topic: 'ai-coding',
    keywords: ['redux', 'mcp'],
    takeaways: [
      'An agent reads what each action changed.',
      'The store keeps its own code.',
      'One middleware does it.',
    ],
    faq: [
      {
        question: 'Does it run in production?',
        answer: 'No. The session is turned on in development.',
      },
    ],
    cover: {},
    isDraft: false,
    wordCount: 900,
    readingMinutes: 4,
    ...changes,
  };
}

/** A frontmatter that keeps the contract, as YAML would hand it over (an unquoted date is a Date). */
export function validFrontmatter(): Record<string, unknown> {
  return {
    title: 'Reading a Redux store from a coding agent',
    description:
      'How a coding agent reads what every dispatched action did to a Redux store, with one middleware and nothing else changed in the app.',
    date: new Date('2026-12-01T00:00:00Z'),
    author: 'rocket-state-team',
    topic: 'ai-coding',
    keywords: ['redux'],
    takeaways: [
      'A coding agent reads what every dispatched action changed in the store.',
      'The store keeps its reducers, its actions and its middleware as they are.',
      'One middleware, added last, reports the store to the session in development.',
    ],
    faq: [
      {
        question: 'Does it run in production?',
        answer: 'No. The session is turned on in development only.',
      },
    ],
  };
}

/** The file of an article: its frontmatter written as plain lines, then its body. */
export function articleSource(
  frontmatterLines: string[],
  body = '## A section\n\nSome words.\n',
): string {
  return `---\n${frontmatterLines.join('\n')}\n---\n\n${body}`;
}
