/**
 * How every component the site registers is written in a page's Markdown copy (`/<page>.md`),
 * decided one by one: no component may vanish from a copy without a decision
 * (`tests/docs.pageCopies.test.ts` fails on a registered component missing here).
 *
 *   figures   it shows figures read from the repository: the copy gives those figures, read from
 *             the same data by `figureMarkdown.ts`
 *   content   it wraps the page's own words: the copy keeps them (`render` may frame them)
 *   sentence  a live demo, a replay or a drawing: one sentence says what it shows, and links to
 *             the page, where it plays
 *   page      it is a whole page of its own (the home page, the blog's lists): that page's copy
 *             is written apart (`build-page-copies.mjs`)
 *   none      it shows nothing a reader reads (a logo beside a name, a menu entry, a redirect)
 */
import type { Attributes } from '../../pageMarkdown.ts';

export type ComponentForm =
  | { kind: 'figures' }
  | { kind: 'content'; render?: (attributes: Attributes, inner: string) => string }
  | { kind: 'sentence'; text: string }
  | { kind: 'page' }
  | { kind: 'none' };

const sentence = (text: string): ComponentForm => ({ kind: 'sentence', text });
const FIGURES: ComponentForm = { kind: 'figures' };
const CONTENT: ComponentForm = { kind: 'content' };

/** A HubRow, as a list item: the event's type, its action, and what it changed. */
function hubRow(attributes: Attributes): string {
  const action = attributes.action === undefined ? '' : ` ${attributes.action}`;
  const changes = attributes.changes === undefined ? '' : `: ${attributes.changes}`;
  const note = attributes.note === undefined ? '' : ` (${attributes.note})`;
  return `- \`${attributes.type ?? ''}\`${action}${changes}${note}`;
}

export const COMPONENT_FORMS: Record<string, ComponentForm> = {
  // Figures read from the repository
  AddedSize: FIGURES,
  AdapterEntries: FIGURES,
  BenchChart: FIGURES,
  BenchGap: FIGURES,
  BenchHeadline: FIGURES,
  BenchRaces: FIGURES,
  BenchSampleCount: FIGURES,
  BlogVisual: FIGURES,
  EntryPoints: FIGURES,
  Fact: FIGURES,
  HubHero: FIGURES,
  HubSize: FIGURES,
  LibraryGrid: FIGURES,
  ReactVersions: FIGURES,
  RecipeSource: FIGURES,
  SizeChart: FIGURES,
  SizeLimits: FIGURES,
  ToolDeck: FIGURES,
  Verdicts: FIGURES,
  VerifiedReleases: FIGURES,

  // The page's own words, kept
  Cards: CONTENT,
  Card: {
    kind: 'content',
    render: (attributes, inner) => `- **[${attributes.title ?? ''}](${attributes.href ?? attributes.link ?? ''})**: ${inner.replace(/\s+/g, ' ').trim()}`,
  },
  Tradeoff: CONTENT,
  CodeCompare: {
    kind: 'content',
    render: (attributes, inner) =>
      inner
        .replace(/<template #left>/g, `**${attributes.left ?? 'Before'}**`)
        .replace(/<template #right>/g, `**${attributes.right ?? 'After'}**`),
  },
  FromGlance: { kind: 'content', render: (attributes, inner) => `**Coming from ${attributes.name ?? ''}, at a glance**\n\n${inner}` },
  BlogFigure: CONTENT,
  HubSession: CONTENT,
  HubStep: {
    kind: 'content',
    render: (attributes, inner) => `**${attributes.who ?? ''}: ${attributes.call ?? ''}**${attributes.detail === undefined ? '' : ` (${attributes.detail})`}\n\n${inner}`,
  },
  HubRows: {
    kind: 'content',
    render: (attributes, inner) => `What \`${attributes.tool ?? ''}(${attributes.call ?? ''})\` returns:\n\n${inner}`,
  },
  HubRow: { kind: 'content', render: (attributes) => hubRow(attributes) },
  HubResult: {
    kind: 'content',
    render: (attributes, inner) =>
      `What \`${attributes.tool ?? ''}(${attributes.call ?? ''})\` returns:\n\n\`\`\`json\n${attributes.result ?? ''}\n\`\`\`\n\n${inner}`,
  },
  HubCompare: {
    kind: 'content',
    render: (attributes) => `- Before: \`${attributes.before ?? ''}\`\n- After: \`${attributes.after ?? ''}\`${attributes.caption === undefined ? '' : `\n\n${attributes.caption}`}`,
  },
  HubDoor: {
    kind: 'content',
    render: (attributes, inner) => {
      const first = attributes.guide === undefined
        ? `[${attributes['link-text'] ?? attributes.linkText ?? attributes.link ?? ''}](${attributes.link ?? ''})`
        : `[Coming from ${attributes['guide-name'] ?? attributes.guideName ?? ''}](${attributes.guide})`;
      return `**${attributes.title ?? ''}**\n\n${inner}\n\n- ${first}\n- [Quick start](${attributes['second-link'] ?? attributes.secondLink ?? '/learn/quickstart'})`;
    },
  },
  TanStackQueryLife: CONTENT,

  // Live demos, replays and drawings
  AdapterScene: sentence('A replay of an agent reading this library through its adapter'),
  AgentDoors: sentence("The two ways in: an agent reads the library an app already uses, or the app moves to Rocket State's own engine"),
  AgentFlow: sentence('A step drawing of the flow this section describes'),
  AgentScene: sentence('A replay of a coding agent fixing a bug by reading the app\'s state through the MCP server'),
  BridgeDiagram: sentence('A drawing of the bridge that sends the state to Redux DevTools and the MCP server'),
  ComparatorDiagram: sentence('A step drawing of a comparator deciding whether a write changed a value'),
  CopyOnWrite: sentence('A step drawing of a write copying only the path it changed'),
  DevtoolsDemo: sentence('A live demo of the app reporting to Redux DevTools'),
  DiamondDiagram: sentence('A step drawing of a diamond dependency, which runs once per write'),
  EffectLifeDiagram: sentence('A step drawing of an effect being run, cleaned up and run again'),
  EventAnatomy: sentence('A drawing of one event, field by field, as the MCP server returns it'),
  HowItWorks: sentence('A step drawing of how a write reaches the components that read it'),
  ItemPodsDiagram: sentence('A step drawing of a list whose rows are pods of their own'),
  JotaiAgentReplay: sentence('A replay of an agent reading Jotai atoms through the MCP server'),
  JotaiLiveStage: sentence('A live demo of a Jotai app reporting to the MCP server'),
  LaunchDiagram: sentence('A step drawing of a batch of writes that wakes each reader once'),
  LeafDiffDiagram: sentence('A step drawing of a reducer pod writing only the leaves that changed'),
  LegendStateAgentReplay: sentence('A replay of an agent reading Legend-State observables through the MCP server'),
  LegendStateLiveStage: sentence('A live demo of a Legend-State app reporting to the MCP server'),
  LiveProof: sentence('A live demo of a write rendering only the component that shows it'),
  LiveStage: sentence("A live demo on the home page's stage of the code beside it"),
  LocalPodsDiagram: sentence('A step drawing of pods that live and die with a component'),
  LoopGuardDiagram: sentence('A step drawing of the loop guard stopping a reaction that writes what it reads'),
  MobxAgentReplay: sentence('A replay of an agent reading MobX stores through the MCP server'),
  MobxLiveStage: sentence('A live demo of a MobX app reporting to the MCP server'),
  OwnerDiagram: sentence('A step drawing of the owner a write is traced back to'),
  PersistDiagram: sentence('A step drawing of a pod written to storage and read back'),
  ProofTiles: sentence('Tiles that show the engine at work: each of its guarantees, played live'),
  ReactAgentReplay: sentence("A replay of an agent reading React's own hooks through the MCP server"),
  ReactCommitCycle: sentence('A drawing of React rendering, committing and running effects'),
  ReactLiveStage: sentence("A live demo of an app of React's own hooks reporting to the MCP server"),
  RecoilAgentReplay: sentence('A replay of an agent reading Recoil atoms through the MCP server'),
  RecoilGraphDiagram: sentence('A drawing of Recoil atoms and the selectors that read them'),
  RecoilLiveStage: sentence('A live demo of a Recoil app reporting to the MCP server'),
  ReduxAgentReplay: sentence('A replay of an agent reading a Redux store through the MCP server'),
  ReduxLiveStage: sentence('A live demo of a Redux app reporting to the MCP server'),
  RenderFlash: sentence('A live demo that flashes each component as it renders'),
  RenderScopeDiagram: sentence('A step drawing of which components render after a write'),
  RequestLife: sentence('A step drawing of an async request from its start to its result'),
  RestoreDiagram: sentence('A step drawing of a pod set back to its first value'),
  RestorePodsDiagram: sentence('A step drawing of every pod set back at once, as tests do'),
  SharedPodDiagram: sentence('A step drawing of one pod shared by several components'),
  SyncTimeline: sentence('A timeline of a synced pod and the store it follows'),
  TanStackQueryAgentReplay: sentence('A replay of an agent reading TanStack Query through the MCP server'),
  TanStackQueryLiveStage: sentence('A live demo of a TanStack Query app reporting to the MCP server'),
  TestIsolationDiagram: sentence('A step drawing of tests kept apart by restoring pods'),
  TypeFlowDiagram: sentence('A step drawing of types flowing from a value to its pods'),
  UndoDiagram: sentence('A step drawing of undo and redo over a pod'),
  ValtioAgentReplay: sentence('A replay of an agent reading Valtio proxies through the MCP server'),
  ValtioLiveStage: sentence('A live demo of a Valtio app reporting to the MCP server'),
  XStateAgentReplay: sentence('A replay of an agent reading XState actors through the MCP server'),
  XStateHandles: sentence('A drawing of the handles an XState app reports its actors by'),
  XStateLiveStage: sentence('A live demo of an XState app reporting to the MCP server'),
  ZustandAgentReplay: sentence('A replay of an agent reading Zustand stores through the MCP server'),
  ZustandLiveStage: sentence('A live demo of a Zustand app reporting to the MCP server'),

  // Whole pages, written apart
  BlogAuthorPage: { kind: 'page' },
  BlogIndex: { kind: 'page' },
  BlogTopicPage: { kind: 'page' },
  HomePage: { kind: 'page' },
  LandingPage: { kind: 'page' },

  // Nothing a reader reads
  LibraryLogo: { kind: 'none' },
  LibraryMenuLink: { kind: 'none' },
  MovedAnchors: { kind: 'none' },
};
