import { callOf, inWords, type CapturedChange } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { ARTICLE, BAD_WRITE, FIXED_STEPS, FLIPPED_BREAK, NEAREST, OLD_ANSWER, OLD_FETCH, STEPS, type Step } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="root.lanes" />`). */
export const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

/** A store's name as a row says it: `Cart`, or `Queries ["shipping",1]`. */
export function storeOf(step: Step): string {
  return step.queryKey === undefined ? step.store : `Queries ${step.queryKey}`;
}

const clickSteps = STEPS.filter((step) => step.action === 'cart/added');

const events: MatrixData = {
  kind: 'matrix',
  title: `${inWords(STEPS.length)} events, three stores`,
  alt: `A table of the ${STEPS.length} events the wait returned, in order, with the last one, a ui/shippingCopied write ${BAD_WRITE.offset} ms after the first click, lit.`,
  source: FROM_CAPTURE,
  corner: '#',
  columns: ['ms', 'Store', 'Action', 'What changed'],
  rows: STEPS.map((step) => ({
    label: String(step.number),
    cells: [{ text: inWords(step.offset) }, { text: storeOf(step) }, { text: `\`${step.action}\`` }, { text: step.summary }],
  })),
  steps: [
    { caption: 'The first click: the cart changes, and the cache starts a request for one item.', rows: clickSteps[1].number - 1, columns: 4 },
    { caption: 'The second click: the same, for two items.', rows: clickSteps[1].number + 2, columns: 4 },
    { caption: 'The answer for two items arrives and is copied, then the customer presses Review order.', rows: OLD_ANSWER.number - 1, columns: 4 },
    {
      caption: `At ${inWords(BAD_WRITE.offset)} ms the answer for one item arrives, and is copied over the shipping.`,
      rows: STEPS.length,
      columns: 4,
      lit: [BAD_WRITE.number - 1],
    },
  ],
};

/** A change as the console shows it, the cache's long label left out of its path. */
function changeOf(change: CapturedChange): string {
  return compactJson({ ...change, path: change.path.replace(/^\["Queries \[[^\]]*\]"\]\.?/, '') });
}

/** The changes the console keeps: the cache's `state` of a fetch and `data` of a success, and every change of a store. */
function keptChanges(step: Step): string[] {
  const changes = step.event.changes ?? [];
  if (step.action === 'added') return ['[ the new entry ]'];
  const watched = step.action === 'fetch' ? /\.state$/ : /\.data$/;
  const kept = step.store === 'Queries' ? changes.filter((change) => watched.test(change.path)) : changes;
  return kept.map(changeOf);
}

/** Each event on a line, and each of its changes on a line under it. */
function waitLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  STEPS.forEach((step, index) => {
    const start = lines.length;
    const close = index === STEPS.length - 1 ? ' }' : ' },';
    lines.push(`  { "type": ${compactJson(step.event.type)}, "action": ${compactJson(step.event.action)},`);
    const changes = keptChanges(step);
    changes.forEach((change, changeIndex) => {
      const opening = changeIndex === 0 ? '    "changes": [' : '                ';
      const ending = changeIndex === changes.length - 1 ? `]${close}` : ',';
      lines.push(`${opening}${change}${ending}`);
    });
    if (step === BAD_WRITE) lit = [start, lines.length];
  });
  lines.push('] }');
  return { lines, lit };
}

const waited = waitLines();
const status = callOf(ARTICLE, 'status').result as { connected: boolean; app: string; cursor: string; labelledPods: string[] };
const waitArgs = callOf(ARTICLE, 'wait_for_event').args;

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The agent asks',
  alt: `An agent's console: the question, a status call and a wait_for_event call that returns ${STEPS.length} events, the last one, a ui/shippingCopied write, lit.`,
  source: FROM_CAPTURE,
  prompt: 'The total is wrong with two items in the cart. Find the first state change after which the shipping does not match the cart.',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "cursor": ${compactJson(status.cursor)},`,
        `  "labelledPods": ${compactJson(status.labelledPods)} }`,
      ],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson(waitArgs),
      lines: waited.lines,
      lit: waited.lit,
      trimmed: "ids, times, the cursor and the cache's other fields left out",
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the three stores report, and the cursor marks now.', calls: 1 },
    { caption: `wait_for_event: the ${inWords(STEPS.length)} changes after the cursor, in order.`, calls: 2 },
    { caption: `The last one, ${inWords(BAD_WRITE.offset)} ms after the first click, copied the shipping for one item.`, calls: 2, isLit: true },
  ],
};

const lanes: DrawingData = {
  kind: 'drawing',
  component: 'EventLanes',
  title: 'Three stores, one order',
  alt: `A timeline of ${STEPS.length} events across the cart, the query cache and the UI store, with a rule check that holds after ${BAD_WRITE.number - 1} of them and fails after the last.`,
  source: FROM_CAPTURE,
  markdown: [
    `Four lanes (\`Cart\`, the cache's two entries, \`Ui\`) on one axis of milliseconds after the first click, with the ${STEPS.length} events at their real times:`,
    ...STEPS.map((step) => `- ${step.number}. ${inWords(step.offset)} ms, ${storeOf(step)}, \`${step.action}\`: the rule ${step.ruleHolds ? 'holds' : 'fails'}`),
  ].join('\n'),
  steps: [
    { caption: 'Three stores on one clock, from the first click.' },
    { caption: `${inWords(STEPS.length)} events, in the order they happened, and the total the page showed.` },
    { caption: 'After each one, do the stores still agree?' },
    { caption: `After event ${BAD_WRITE.number}, they do not: the page shows the shipping for one item.` },
  ],
};

const stores: DrawingData = {
  kind: 'drawing',
  component: 'ThreeStores',
  title: 'Which store is wrong?',
  alt: 'Three store panels where the cart and the cache hold correct values and the UI store holds the answer for one item.',
  source: FROM_CAPTURE,
  markdown: 'Three panels, from `get_state` at the end of the run: `Cart` holds two items (right), `Queries` holds each answer under its own key (right), and `Ui` holds the shipping for one item (wrong), the same value as the cache entry `["shipping",1]`.',
  steps: [{ caption: 'What each store holds at the end.' }, { caption: 'Two are right. One holds the answer for one item.' }, { caption: 'The cache is right. The copy is wrong.' }],
};

const nearest: DrawingData = {
  kind: 'drawing',
  component: 'NearestEvent',
  title: 'The nearest event is not the cause',
  alt: 'A timeline where the event nearest the failure is ruled out and an orange line links the wrong write to a request that started at the first click.',
  source: FROM_CAPTURE,
  markdown: `The \`Queries ["shipping",1]\` and \`Ui\` lanes. \`ui/stepChanged\`, ${inWords(BAD_WRITE.offset - NEAREST.offset)} ms before the bad write, changed only \`Ui.step\`. The bad write's value matches the answer of the request that began at the first click (fetch at ${inWords(OLD_FETCH.offset)} ms, success at ${inWords(OLD_ANSWER.offset)} ms).`,
  steps: [
    { caption: 'The nearest event in time is the obvious suspect.' },
    { caption: 'It changed only Ui.step. It did not touch the shipping.' },
    {
      caption: `The value matches a request that began ${inWords(OLD_ANSWER.offset - OLD_FETCH.offset)} ms earlier. A match by value, not proof.`,
    },
  ],
};

const flip: DrawingData = {
  kind: 'drawing',
  component: 'FlipBars',
  title: 'Change one thing',
  alt: 'Two timelines of the UI store, one that ends on the wrong shipping and one that ends right after a wrong middle.',
  source: FROM_CAPTURE,
  markdown: `Two runs of the shipping the page shows. When the quote for one item is slow, the shipping is right, then wrong to the end. When the quote for two items is slow, the shipping is wrong from the first answer (the rule fails after event ${FLIPPED_BREAK.number}) until the second answer puts it right.`,
  steps: [
    { caption: 'Quote for one item is slow: the page ends wrong.' },
    { caption: 'Quote for two items is slow: wrong in the middle, then right.' },
    { caption: 'The last answer to arrive wins, whichever it is.' },
  ],
};

const verdict: DrawingData = {
  kind: 'drawing',
  component: 'FixBars',
  title: 'Red, then green',
  alt: 'Two UI timelines, the buggy run ending in a wrong write and the fixed run ending without it, each with its test result.',
  source: FROM_CAPTURE,
  markdown: `Before the fix, the old answer is copied last and the test fails. After it, the same ${FIXED_STEPS.length} events arrive in the same order, the old answer stays in the cache, nothing is written after it, and the test passes.`,
  steps: [
    { caption: 'Before: the old answer is copied last, and the test fails.' },
    { caption: 'After: the old answer lands in the cache and is not copied. The test passes.' },
    { caption: 'Same order. One write less.' },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  events,
  console: agentConsole,
  lanes,
  stores,
  nearest,
  flip,
  verdict,
};
