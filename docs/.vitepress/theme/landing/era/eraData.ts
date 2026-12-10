/**
 * "Built for the Agentic Era": who the section speaks to, the six things it
 * shows them, and the figures on those six, every one of which is read from
 * the repository when the site is built: the package's own description of
 * itself, the size limit the build is held to, the versions the gates run
 * against, the migration guides that exist, the tools the MCP server lists.
 * A figure that changes there changes here.
 */
import { TOOL_DEFINITIONS } from '@rocket-internal/mcp/toolDefinitions';
import sizeLimits from '../../../../../.size-limit.json';
import packageFile from '../../../../../package.json';
import gatesScript from '../../../../../scripts/run-gates.mjs?raw';

export type AudienceId = 'enterprise' | 'startups' | 'vibe';
export type ProofId = 'adopt' | 'react' | 'origin' | 'tuning' | 'package' | 'agent';

export interface Audience {
  id: AudienceId;
  title: string;
  /** One line, for this reader. */
  pitch: string;
  /** What it means for them, in a sentence, shown while they are the one chosen. */
  detail: string;
  /** Where this reader would go next. */
  linkText: string;
  link: string;
  /** The three proofs that matter most to them, in the order they are wired. */
  proofs: [ProofId, ProofId, ProofId];
}

export interface Proof {
  id: ProofId;
  title: string;
  text: string;
  link: string;
}

// ------------------------------------------------------------------ the figures

/**
 * Every React version the gates run the whole suite against, as "16.8", "17", "18", "19":
 * the oldest with its minor version, because that is the floor, the others by their major.
 */
function readTestedReactVersions(): string[] {
  const list = /REACT_VERSIONS = \[([^\]]*)\]/.exec(gatesScript)?.[1] ?? '';
  const versions = Array.from(list.matchAll(/'(\d+)\.(\d+)\.\d+'/g), (parts, index) =>
    index === 0 && parts[2] !== '0' ? `${parts[1]}.${parts[2]}` : parts[1],
  );
  if (versions.length > 0) {
    return versions;
  }
  // The script changed shape: say only what the package itself declares
  return [packageFile.peerDependencies.react.replace(/[^\d.]/g, '').replace(/\.0$/, '')];
}

export const REACT_VERSIONS = readTestedReactVersions();
/** What is installed along with the package: the entries of `dependencies`, a key it does not even have. */
export const DEPENDENCY_COUNT = Object.keys(
  (packageFile as { dependencies?: Record<string, string> }).dependencies ?? {},
).length;
export const LICENSE = packageFile.license;
/** The gzipped size the core entry may not exceed, as the size gate states it ("3.9 kB"). */
export const CORE_SIZE_LIMIT =
  (sizeLimits as Array<{ path: string; limit: string }>).find(
    (entry) => entry.path === 'dist/index.js',
  )?.limit ?? '';
/** One guide for each library a team might be coming from (`docs/from/`, without the page that introduces them). */
export const MIGRATION_GUIDE_COUNT = Object.keys(
  import.meta.glob(['../../../../from/*.md', '!../../../../from/index.md']),
).length;
/** The MCP tools that read the app's state. None writes it. */
export const READING_TOOL_COUNT = TOOL_DEFINITIONS.filter(
  (tool) => tool.annotations.readOnlyHint === true,
).length;

// ---------------------------------------------------------------- what is shown

export const AUDIENCES: Audience[] = [
  {
    id: 'enterprise',
    title: 'Enterprise',
    pitch: 'Adopt it without a rewrite.',
    detail:
      'Move one screen at a time, on the React you already run, and know who made every change.',
    linkText: 'Coming from Redux Toolkit',
    link: '/from/redux-toolkit',
    proofs: ['adopt', 'react', 'origin'],
  },
  {
    id: 'startups',
    title: 'Startups',
    pitch: 'Ship the product, not the plumbing.',
    detail: 'State, requests and reducers in one small package that is fast before you tune it.',
    linkText: 'Quick start',
    link: '/learn/quickstart',
    proofs: ['tuning', 'react', 'package'],
  },
  {
    id: 'vibe',
    title: 'Vibe coders',
    pitch: 'Your agent sees what it broke.',
    detail: 'One command, and the agent building your app reads what each click did. No guessing.',
    linkText: 'Set up your agent',
    link: '/learn/practice/mcp',
    proofs: ['tuning', 'origin', 'agent'],
  },
];

/** In the order of the grid: three above the wire that feeds them, three below it. */
export const PROOFS: Proof[] = [
  {
    id: 'adopt',
    title: 'One screen at a time',
    text: 'Props and other hooks become pods, so old code and new code share a screen.',
    link: '/learn/react/synced-pod',
  },
  {
    id: 'react',
    title: 'The React you already run',
    text: 'Every test runs on each, and on React Native, Next.js and the React Compiler.',
    link: '/why/react-compatibility',
  },
  {
    id: 'origin',
    title: 'Every write has a name',
    text: 'Each change says who made it and what it woke, for your team and your agent.',
    link: '/learn/practice/devtools',
  },
  {
    id: 'tuning',
    title: 'Nothing to tune',
    text: 'No selectors to memoize, no dependency arrays. The fast path is the only path.',
    link: '/learn/how-it-works',
  },
  {
    id: 'package',
    title: 'One package, nothing else',
    text: 'State, requests, reducers and persistence. It brings no dependencies.',
    link: '/why/bundle-size',
  },
  {
    id: 'agent',
    title: 'One command for your agent',
    text: 'It answers only your machine. Its tools read your state and never write it.',
    link: '/learn/practice/mcp',
  },
];
