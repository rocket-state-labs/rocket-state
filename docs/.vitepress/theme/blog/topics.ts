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
    id: 'ai-coding',
    name: 'AI coding',
    description:
      'Give Claude Code, Cursor or Codex the state of your running app. Coding agents, MCP and runtime context: how to debug with an agent that can see.',
    motif: 'signal',
    nextPages: [
      { text: 'Give your agent your state', link: '/agent/' },
      { text: 'Run the server, connect your agent', link: '/agent/connect' },
      { text: 'The loop and the tools', link: '/agent/loop' },
    ],
  },
  {
    id: 'vibe-coding',
    name: 'Vibe coding',
    description:
      'Build an app with an AI agent and keep it working, even if you are not a specialist. Plain words, real steps, and an agent that sees what your app does.',
    motif: 'launch',
    nextPages: [
      { text: 'Give your agent your state', link: '/agent/' },
      { text: 'Find your library', link: '/libraries/' },
      { text: 'Run the server, connect your agent', link: '/agent/connect' },
    ],
  },
  {
    id: 'state-management',
    name: 'State management',
    description:
      'State management for React and TypeScript: libraries compared, how rendering works, benchmarks published in full, and the engine Rocket State runs on.',
    motif: 'race',
    nextPages: [
      { text: 'Speed, memory and startup', link: '/why/speed' },
      { text: 'Feature comparison', link: '/why/comparison' },
      { text: 'How it works', link: '/learn/how-it-works' },
    ],
  },
  {
    id: 'integrations',
    name: 'Integrations',
    description:
      'Your state library, read by your coding agent: Redux, Zustand, TanStack Query, XState, React hooks, MobX, Jotai and Valtio, one article for each.',
    motif: 'orbits',
    nextPages: [
      { text: 'Find your library', link: '/libraries/' },
      { text: 'Turn a session on', link: '/agent/session' },
      { text: 'Every release of every library, tested', link: '/why/adapter-compatibility' },
    ],
  },
  {
    id: 'engineering',
    name: 'Engineering',
    description:
      'How Rocket State is built and tested: its architecture, the checks behind every release, and the decisions that keep it small, fast and easy to read.',
    motif: 'graph',
    nextPages: [
      { text: 'How it works', link: '/learn/how-it-works' },
      { text: 'The full benchmark report', link: '/why/report' },
      { text: 'Every release of every library, tested', link: '/why/adapter-compatibility' },
    ],
  },
];

export function topicOf(id: string): BlogTopic | undefined {
  return TOPICS.find((topic) => topic.id === id);
}
