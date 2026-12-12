import { callOf } from '../capture.ts';
import type { ConsoleData, DrawingData, VisualData } from '../../visuals/types.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import {
  AGENT,
  BURST_ADDITIONS,
  BURST_ONE_CONTEXT,
  BURST_PODS,
  LINES,
  readersRendered,
  rendersOf,
  setupOf,
  WRITES,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="reactContext.setups" />`). */
const FROM_CAPTURE = 'Counted by the capture of this article: React in jsdom, a development build, one write per act()';

const cartOne = setupOf('cart', '1');
const cartSplit = setupOf('cart', '5');
const routePlain = setupOf('route', '1');
const routeMemo = setupOf('route', '2');

const setups: DrawingData = {
  kind: 'drawing',
  component: 'SetupTrees',
  title: 'What one write renders, setup by setup',
  alt: `Seven setups and which of three readers render for one write: setups 1 to 4 render ${readersRendered(cartOne)} for a cart write, 5 to 7 render ${readersRendered(cartSplit)}.`,
  source: FROM_CAPTURE,
  markdown: WRITES.filter((write) => write.id === 'cart' || write.id === 'route')
    .map(
      (write) =>
        `**${write.what}:** ${write.setups
          .map((setup) => `setup ${setup.id} renders ${rendersOf(setup)} (ThemeLabel ${setup.readers[0]}, UserName ${setup.readers[1]}, CartBadge ${setup.readers[2]}, Footer ${setup.footer})`)
          .join('; ')}.`,
    )
    .join('\n\n'),
  steps: [
    { caption: `Same write, seven setups: one context renders ${readersRendered(cartOne)} readers, the others ${readersRendered(cartSplit)}.` },
    {
      caption: `Memoizing stops a render the value did not cause: a route change renders ${readersRendered(routePlain)} with a plain value, ${readersRendered(routeMemo)} with useMemo.`,
    },
    { caption: 'Splitting and selecting stop a render the write did not cause.' },
  ],
};

const burst: DrawingData = {
  kind: 'drawing',
  component: 'HundredWrites',
  title: `Renders over ${BURST_ADDITIONS} writes`,
  alt: `Three counters reach ${BURST_ONE_CONTEXT.readers[0]} under one context, while under split contexts or a store only the cart badge counts.`,
  source: FROM_CAPTURE,
  markdown: `${BURST_ADDITIONS} cart additions, each its own event. One context: ThemeLabel ${BURST_ONE_CONTEXT.readers[0]}, UserName ${BURST_ONE_CONTEXT.readers[1]}, CartBadge ${BURST_ONE_CONTEXT.readers[2]}, ${rendersOf(BURST_ONE_CONTEXT)} reader renders. Split contexts, Zustand, pods: ThemeLabel ${BURST_PODS.readers[0]}, UserName ${BURST_PODS.readers[1]}, CartBadge ${BURST_PODS.readers[2]}, ${rendersOf(BURST_PODS)} reader renders.`,
  steps: [
    { caption: 'One cart addition. One context renders every reader; the others render the badge.' },
    { caption: `${BURST_ADDITIONS} cart additions, each its own event.` },
    {
      caption: `${BURST_ADDITIONS} cart additions: ${rendersOf(BURST_ONE_CONTEXT)} reader renders against ${rendersOf(BURST_PODS)}.`,
    },
  ],
};

const [throughContext, , , throughPods] = LINES;

const derived: DrawingData = {
  kind: 'drawing',
  component: 'DerivedBadge',
  title: 'A badge that shows a derived value',
  alt: 'A quantity change flows through a context to a lines badge, and a selector stops it because the count of lines is the same.',
  source: 'Counted by the capture of this article (lines.tsx)',
  markdown: `The fuel cell's quantity goes from ${throughContext.before} to ${throughContext.after}; the cart still has ${throughContext.lineCount} lines. Through a context, the LineCount badge ran ${throughContext.badge}x. Through a selector of lines.length, it ran ${throughPods.badge}x.`,
  steps: [
    { caption: `The fuel cell's quantity goes from ${throughContext.before} to ${throughContext.after}. The list changed. The number of lines did not.` },
    { caption: `Through a context, the badge runs: LineCount ran ${throughContext.badge}x.` },
    { caption: `Through a selector, the answer is still ${throughPods.lineCount}: LineCount ran ${throughPods.badge}x.` },
  ],
};

const decide: DrawingData = {
  kind: 'drawing',
  component: 'DecisionFlow',
  title: 'How to decide',
  alt: 'A flow chart from the question of how often a value changes to Context, split contexts or a store with selectors.',
  source: 'Our recommendation, built on the counts above',
  markdown:
    'Does the value change rarely? Context. Do its readers all show what changed? Context. Independent values you can name? Split contexts. A derived part, or many writes a second? A store with selectors. Each subtree needs its own copy? Keep a context, and carry the store in it.',
  steps: [
    { caption: 'A value that changes rarely stays in Context.' },
    { caption: 'So does one whose readers all show what changed.' },
    { caption: 'Independent values you can name: split the contexts.' },
    { caption: 'A derived part, or many writes to many readers: a store with selectors.' },
    { caption: 'Count first, then choose. A subtree that needs its own copy keeps a context to carry it.' },
  ],
};

/** The `status` answer, cut to what an agent reads first: one line for each label. */
function statusLines(): string[] {
  const status = callOf(AGENT, 'status').result as Record<string, unknown> & {
    labels: Array<Record<string, unknown>>;
  };
  const labels = status.labels.map(({ label, source, events }) => `    ${compactJson({ label, source, events })}`);
  return [
    `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)},`,
    `  "cursor": ${compactJson(status.cursor)},`,
    '  "labels": [',
    ...labels.map((line, index) => (index < labels.length - 1 ? `${line},` : line)),
    '] }',
  ];
}

interface ReportedEvent {
  id: number;
  msSinceSessionStart: number;
  type: string;
  origin?: string;
  action?: unknown;
  changes?: unknown[];
}

const waited = callOf(AGENT, 'wait_for_event');
const [clickEvent] = (waited.result as { events: ReportedEvent[] }).events;

const eventLines = [
  '{ "events": [',
  `  { "msSinceSessionStart": ${clickEvent.msSinceSessionStart}, "type": ${compactJson(clickEvent.type)},`,
  `    "origin": ${compactJson(clickEvent.origin)},`,
  `    "action": ${compactJson(clickEvent.action)},`,
  `    "changes": ${compactJson(clickEvent.changes)} }`,
  '] }',
];

const agent: ConsoleData = {
  kind: 'console',
  title: "The agent reads a Context provider's hook",
  alt: "An agent's console: a status call and a wait_for_event call, and the click's event, with its origin AddButton lit.",
  source: 'Captured from the MCP server built from this repository',
  prompt: 'What did the click on "Add a fuel cell" change?',
  note: 'Calls made by a script of ours over MCP, the way a client makes them.',
  entries: [
    { tool: 'status', args: '{}', lines: statusLines(), trimmed: 'the rest of status left out' },
    { tool: 'wait_for_event', args: compactJson(waited.args), lines: eventLines, lit: [2, 3], trimmed: 'the id and the cursor left out' },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the provider\'s two labelled hooks have reported. Its cursor marks now.', calls: 1 },
    { caption: 'The script clicks "Add a fuel cell". wait_for_event returns the click\'s event.', calls: 2 },
    { caption: `The event names the component whose button made the change: ${clickEvent.origin}.`, calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { setups, burst, derived, decide, agent };
