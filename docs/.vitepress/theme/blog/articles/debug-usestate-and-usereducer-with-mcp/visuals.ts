import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, VisualData } from '../../visuals/types.ts';
import {
  ANTENNA,
  BUG,
  BUG_STEPS,
  eventLine,
  firstStatusOf,
  FIXED_STEPS,
  labelOf,
  TESTS,
  TYPED,
  type HookEvent,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="usestate.timeline" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository, React in jsdom';

const LABELS = firstStatusOf(BUG).labels;

const readable: DrawingData = {
  kind: 'drawing',
  component: 'HookChips',
  title: 'Which hooks can be read',
  alt: 'A component tree whose four labelled hooks connect to the server and whose unlabelled hooks do not.',
  source: 'Conceptual: the four labels are the ones the capture reported; the grey hooks stand for any hook left unlabelled',
  markdown: `Conceptual. A tree of \`Checkout\` and \`CouponForm\` with their hooks. The labelled hooks (${LABELS.map((label) => `\`${label.source}\` "${label.label}"`).join(', ')}) report to the server; a \`useRef\`, a \`useContext\` and an unlabelled \`useState\` do not.`,
  steps: [
    { caption: "React's hooks report nothing." },
    { caption: 'A label makes one hook readable.' },
    { caption: 'What you label reaches the server.' },
  ],
};

function stepMarkdown(step: (typeof BUG_STEPS)[number]): string {
  const events = step.events.length === 0 ? 'no event (timed out)' : step.events.map((event) => `\`${eventLine(event)}\``).join(', ');
  return `- **${step.action}**: box ${JSON.stringify(step.box)}, ${step.lines.join(', ')}. Events: ${events}.`;
}

const timeline: DrawingData = {
  kind: 'drawing',
  component: 'CouponTimeline',
  title: 'Four steps, and what each one changed',
  alt: 'A timeline of four shopper actions with the events each caused, where adding the second item ends the coupon draft and starts it again empty.',
  source: FROM_CAPTURE,
  markdown: BUG_STEPS.map(stepMarkdown).join('\n'),
  steps: [
    { caption: `${BUG_STEPS[0].action}: the cart and the total change, and the empty draft quietly ends and starts again.` },
    { caption: `${BUG_STEPS[1].action}: the draft changes, from ${BUG_STEPS[1].events[0]?.origin as string}.` },
    { caption: `${ANTENNA.action}: the draft ends and starts again, with no action and no origin.` },
    { caption: `${BUG_STEPS[3].action}: the draft was empty, so nothing changed.` },
  ],
};

/** An event as the console shows it, without its id and time: its type, then its action and changes on lines of their own. */
function consoleLines(event: HookEvent, isLast: boolean): string[] {
  const { id: _id, msSinceSessionStart: _time, action, changes, ...rest } = event;
  const head = compactJson(rest).slice(0, -2);
  const more = [action === undefined ? '' : `    "action": ${compactJson(action)}`, changes === undefined ? '' : `    "changes": ${compactJson(changes)}`].filter((line) => line !== '');
  const close = isLast ? ' }' : ' },';
  if (more.length === 0) return [`  ${head}${close}`];
  return [`  ${head},`, ...more.map((line, index) => (index === more.length - 1 ? `${line}${close}` : `${line},`))];
}

const antennaLines = ['{ "events": [', ...ANTENNA.events.flatMap((event, index) => consoleLines(event, index === ANTENNA.events.length - 1)), '], "timedOut": false }'];
const endedLine = antennaLines.findIndex((line) => line.includes('"ended": true'));
const statusLabels = LABELS.map(({ label, source }) => ({ label, source }));

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The script asks',
  alt: 'A console with a status call listing four labels and a wait_for_event call whose first event, the coupon draft ending, is lit.',
  source: FROM_CAPTURE,
  prompt: `The shopper typed ${TYPED}, added an item, and the box is empty.`,
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        '{ "connected": true, "labels": [',
        ...statusLabels.map((label, index) => `    ${compactJson(label)}${index === statusLabels.length - 1 ? '' : ','}`),
        '] }',
      ],
      trimmed: 'the cursor and the counts left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ ...ANTENNA.args, since: '…' }),
      lines: antennaLines,
      lit: [endedLine, endedLine + 1],
      trimmed: 'ids, times and the cursor left out',
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: `status: ${LABELS.length} labels, one per labelled hook.`, calls: 1 },
    { caption: `wait_for_event after "${ANTENNA.action}": ${ANTENNA.events.length} events.`, calls: 2 },
    { caption: `The first says the component that held ${labelOf(ANTENNA.events[0])} ended.`, calls: 2, isLit: true },
  ],
};

const remount: DrawingData = {
  kind: 'drawing',
  component: 'TwoTrees',
  title: 'Why the draft was thrown away',
  alt: 'Two trees showing a coupon form replaced on every render when it is declared inside its parent, and kept when it is declared once.',
  source: 'Conceptual, from React\'s "Preserving and Resetting State"; the values are the capture\'s',
  markdown: `Conceptual. Declared inside \`Checkout\`, \`CouponForm\` is a new function on every render: render 2 puts a different component at the same place, React discards the old one and its draft ${JSON.stringify(TYPED)}, and the new one starts at "". Declared once, the same \`CouponForm\` is at that place on both renders, and the draft stays ${JSON.stringify(FIXED_STEPS[2].box)}.`,
  steps: [
    { caption: `Render 1: CouponForm holds "${TYPED}" in both files.` },
    { caption: 'A new function each render is a new component.' },
    { caption: 'A function declared once keeps its state.' },
  ],
};

/** The test run's lines the drawing shows, read from the capture's screen. */
function testRunMarkdown(): string {
  return TESTS.screen
    .filter((line) => line.startsWith('$') || /^[✖✔] the/.test(line) || line.includes("!==") || /^ℹ (pass|fail)/.test(line))
    .map((line) => `    ${line}`)
    .join('\n');
}

const tests: DrawingData = {
  kind: 'drawing',
  component: 'TestRuns',
  title: 'The test, before and after the fix',
  alt: 'A terminal where the test fails against the nested component and passes against the fixed one.',
  source: "Captured: Node's test runner, the JSX compiled by the recipe's jsx.mjs",
  markdown: testRunMarkdown(),
  steps: [{ caption: 'Against the nested CouponForm: the box is empty, so the test fails.' }, { caption: 'Against the fixed file: both tests pass.' }],
};

export const VISUALS: Record<string, VisualData> = {
  readable,
  timeline,
  console: agentConsole,
  remount,
  tests,
};
