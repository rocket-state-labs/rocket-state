import type { CoverMotif } from './cover/composition.ts';

/**
 * The blog's topics: a short list chosen by hand. An article has exactly one. Each topic has a
 * page of its own (`/blog/topics/<id>`), built only once an article of it is published, so its
 * name and description are real words a reader (and a search engine) can judge it by. Its motif
 * is the drawing every cover of the topic shares (`cover/`), and its next pages are where an
 * article of it sends the reader at its end.
 *
 * Adding a topic is adding an entry here. Renaming an id moves every article of it to a new
 * address: give the old one a line in `docs/public/_redirects`.
 */
export interface BlogTopic {
  /** The topic's address and the `topic` an article names: lowercase words and hyphens. */
  id: string;
  name: string;
  /** Two or three sentences: the topic page's lede and its meta description (110 to 160 characters). */
  description: string;
  motif: CoverMotif;
  /** Two or three pages of the docs an article of this topic leads into at its end. */
  nextPages: Array<{ text: string; link: string }>;
}

export const TOPICS: BlogTopic[] = [
  {
    id: 'agents',
    name: 'Coding agents',
    description:
      'How a coding agent reads the state of a running app: what changed, who changed it and what that woke up, through one MCP server.',
    motif: 'signal',
    nextPages: [
      { text: 'Give your agent your state', link: '/agent/' },
      { text: 'Run the server, connect your agent', link: '/agent/connect' },
      { text: 'The loop and the tools', link: '/agent/loop' },
    ],
  },
  {
    id: 'state-libraries',
    name: 'State libraries',
    description:
      'The state library your app already uses, seen by your agent through one session. Patterns that hold in every library the adapters serve.',
    motif: 'orbits',
    nextPages: [
      { text: 'Find your library', link: '/libraries/' },
      { text: 'Turn a session on', link: '/agent/session' },
      { text: 'Every release of every library, tested', link: '/why/adapter-compatibility' },
    ],
  },
  {
    id: 'engine',
    name: 'Inside the engine',
    description:
      'How the Rocket State engine works: pods, satellites, computed values that never glitch, and renders that touch only what changed.',
    motif: 'graph',
    nextPages: [
      { text: 'Quick start', link: '/learn/quickstart' },
      { text: 'How it works', link: '/learn/how-it-works' },
      { text: 'The core API', link: '/reference/core' },
    ],
  },
  {
    id: 'performance',
    name: 'Performance',
    description:
      'Speed, memory, startup and bundle size, measured the same way for every library and published in full, with how each number is taken.',
    motif: 'race',
    nextPages: [
      { text: 'Speed, memory and startup', link: '/why/speed' },
      { text: 'Bundle size', link: '/why/bundle-size' },
      { text: 'The full benchmark report', link: '/why/report' },
    ],
  },
  {
    id: 'releases',
    name: 'Releases',
    description:
      'What each release of Rocket State adds and how to use it the day it ships, tested against every supported release of React and each library.',
    motif: 'launch',
    nextPages: [
      { text: 'Install', link: '/learn/install' },
      { text: 'React 16.8 to 19', link: '/why/react-compatibility' },
      { text: 'Every release of every library, tested', link: '/why/adapter-compatibility' },
    ],
  },
];

export function topicOf(id: string): BlogTopic | undefined {
  return TOPICS.find((topic) => topic.id === id);
}
