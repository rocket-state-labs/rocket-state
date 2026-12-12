import type { DrawingData, MatrixCell, MatrixData, VisualData } from '../../visuals/types.ts';
import { BUG_NAMES, BUGS, ROUNDS, changeLine, firstEvent, type BugName, type Evidence } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="samebug.evidence" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository; the click is a DOM click in jsdom';

/** Where each bug sends the reader next: what the evidence points at. */
const WHERE_TO_LOOK: Record<BugName, string> = {
  noDispatch: 'Why the handler does not dispatch',
  wrongType: 'The action type',
  inPlace: "The reducer's copy",
  staleCount: 'The duplicated field',
  noSubscribe: 'How the badge reads state',
};

/** The event after the click, in a cell: none, an action with no changes, a change in place, a change. */
function eventCell(evidence: Evidence): MatrixCell {
  const event = firstEvent(evidence);
  if (event === undefined) return { text: evidence.timedOut ? 'none (timed out)' : 'none' };
  if (event.changes === undefined) return { text: `\`${event.action?.type ?? event.type}\`, no changes` };
  const path = event.changes[0].path.replace(/^Shop\.cart\./, '');
  const inPlace = (event as { changedInPlace?: boolean }).changedInPlace === true;
  return { text: inPlace ? `\`changedInPlace\`, \`${path}\`` : `\`${path}\` added` };
}

/** The cart afterwards, in a cell: its items, and its count where it has one. */
function storeCell(evidence: Evidence): MatrixCell {
  const items = evidence.cartValue.items as unknown[];
  const list = items.length === 0 ? 'no items' : items.map((item) => `\`${String(item)}\``).join(', ');
  if (!('count' in evidence.cartValue)) return { text: list };
  return { text: `${list}, \`count: ${String(evidence.cartValue.count)}\`` };
}

const evidence: MatrixData = {
  kind: 'matrix',
  title: 'What the evidence says for each bug',
  alt: 'Five bugs against three observations: the screen reads 0 for all five, while the event after the click and the store afterwards differ from bug to bug.',
  source: FROM_CAPTURE,
  corner: 'Observation',
  columns: BUG_NAMES.map((name, index) => `${index + 1} ${name}`),
  rows: [
    { label: 'Screen after the click', cells: BUG_NAMES.map((name) => ({ text: BUGS[name].badge })) },
    { label: 'Event after the click', cells: BUG_NAMES.map((name) => eventCell(BUGS[name])) },
    { label: 'Items in the store afterwards', cells: BUG_NAMES.map((name) => storeCell(BUGS[name])) },
    { label: 'Where to look', cells: BUG_NAMES.map((name) => ({ text: WHERE_TO_LOOK[name] })) },
  ],
  steps: [
    { caption: `The screen: five bugs, and the badge reads ${BUGS.noDispatch.badge} for each.`, rows: 1, columns: 5 },
    { caption: 'Add the event after the click: none, an action that changed nothing, a change in place, and two plain changes.', rows: 2, columns: 5 },
    { caption: 'Add the store: the last two had the same event, and only the count tells them apart.', rows: 3, columns: 5 },
    { caption: 'Five different stories, each pointing at a different place in the code.', rows: 4, columns: 5, lit: [3] },
  ],
};

const chain: DrawingData = {
  kind: 'drawing',
  component: 'FaultChain',
  title: 'Where one 0 can come from (a sketch)',
  alt: 'A chain from click to handler, dispatch, reducer, store, selector and badge, with five faults marked along it and a screenshot seeing only the last link.',
  markdown: [
    'A conceptual chain: click, handler, dispatch, reducer, store, selector, badge on screen. The five bugs sit at different links:',
    '',
    '1. `noDispatch`: the handler.',
    '2. `wrongType`: the action type, between the handler and the reducer.',
    '3. `inPlace`: the reducer.',
    '4. `staleCount`: the shape of the store, read by the selector.',
    '5. `noSubscribe`: the badge.',
    '',
    `A screenshot sees only the badge, which reads ${BUGS.noDispatch.badge} for all five. \`status\`, \`wait_for_event\` and \`get_state\` read the links from dispatch to the store.`,
  ].join('\n'),
  steps: [
    { caption: 'A click starts a chain: handler, dispatch, reducer, store, selector, and the badge on screen.' },
    { caption: 'A screenshot sees only the end of it.' },
    { caption: `Five different faults, at five different links, all end in the same ${BUGS.noDispatch.badge}.` },
    { caption: 'Evidence is read in the middle: what was dispatched and what the store holds.' },
  ],
};

function roundLine(round: Evidence, index: number): string {
  const event = firstEvent(round);
  const events = event === undefined ? 'no event' : `\`${event.action?.type ?? event.type}\`, ${(event.changes ?? []).map((change) => `\`${changeLine(change)}\``).join(', ')}`;
  return `| ${index + 1} | ${events} | \`${round.cart}\` | ${round.badge} |`;
}

const rounds: DrawingData = {
  kind: 'drawing',
  component: 'ThreeRounds',
  title: 'A correct fix that looks like a failure',
  alt: `Three rounds of the two-bug app: the screen stays at ${ROUNDS[1].badge} after the first patch while the evidence shows the click now reaches the store, and the badge reaches ${ROUNDS[2].badge} after the second patch.`,
  source: FROM_CAPTURE,
  markdown: [
    '| Round | Event after the click | `Shop.cart` afterwards | Badge |',
    '| :-- | :-- | :-- | :-- |',
    ...ROUNDS.map(roundLine),
  ].join('\n'),
  steps: [
    { caption: `Round 1, both bugs: no event, and the badge reads ${ROUNDS[0].badge}.` },
    { caption: 'Patch 1 fixes the handler.' },
    { caption: `Round 2: the badge still reads ${ROUNDS[1].badge}, but the click now reaches the store.` },
    { caption: 'Patch 2 fixes the count.' },
    { caption: `Round 3: the badge reads ${ROUNDS[2].badge}. The evidence moved one round before the screen did.` },
  ],
};

const prompt: DrawingData = {
  kind: 'drawing',
  component: 'PromptSteps',
  title: 'The prompt, step by step',
  alt: 'The six steps of the prompt: reproduce, list rival causes, collect evidence, rule causes out, change only what is left, verify.',
  markdown: [
    '1. Reproduce it.',
    '2. List the rival causes, with what would confirm or rule out each.',
    '3. Collect evidence before editing: what was dispatched, what the state holds afterwards, what the component received.',
    '4. Rule causes out.',
    '5. Change only what the remaining cause needs.',
    '6. Verify with the same observations, and a test.',
  ].join('\n'),
  steps: [
    { caption: 'First a reproduction, then every rival cause and how to test it.' },
    { caption: 'Evidence before any edit: what was dispatched, what the state holds, what the component received.' },
    { caption: 'Rule out what the evidence rules out, then change only what is left.' },
    { caption: 'Verify with the same observations. After two failed attempts, stop and summarise.' },
  ],
};

export const VISUALS: Record<string, VisualData> = { chain, evidence, rounds, prompt };
