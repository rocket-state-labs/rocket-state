import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, MatrixData, MatrixRow, VisualData } from '../../visuals/types.ts';
import { callOf, type CapturedEvent } from '../capture.ts';
import {
  ACTIONS,
  baselineMatches,

  CAPTURE,
  changeOf,
  CHECKS,
  eventsOfRun,
  FACTS,
  FAILED_EXPECTED,
  FAILED_INDEX,
  FAILED_SEQUENCE,
  FAILED_TOTAL,
  passed,
  SEQUENCES_CHECKED,
  VERSIONS,
  type Version,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="regress.checks" />`). */
const FROM_CAPTURE = 'Captured from the MCP server and the test runner, run on this repository';

const writers: VisualData = {
  kind: 'drawing',
  component: 'ThreeWriters',
  title: 'Three writers, one total',
  alt: 'Three functions write one cart total; after the change two use the coupon-aware calculation and one still subtracts a full price.',
  source: "Drawn from the four versions of cart.mjs in this article's recipe",
  markdown: [
    'Before the change, `add` and `remove` write `Cart.total`. The coupon change adds `applyCoupon` and moves `add` to',
    '`totalFor(items, coupon)`, while `remove` still subtracts a full price from the stored total.',
  ].join(' '),
  steps: [
    { caption: 'Before the change, two functions write the total.' },
    { caption: 'The change adds applyCoupon, and moves add to totalFor.' },
    { caption: 'One writer still subtracts a full price, as if no coupon existed.' },
  ],
};

const grid: VisualData = {
  kind: 'drawing',
  component: 'InvariantGrid',
  title: 'One rule, every short sequence',
  alt: `A grid of ${SEQUENCES_CHECKED} sequences of actions, the first ${FAILED_INDEX} passing and sequence ${FAILED_INDEX + 1} failing: ${FAILED_SEQUENCE.join(', ')} leaves the total at ${FAILED_TOTAL}, expected ${FAILED_EXPECTED}.`,
  source: FROM_CAPTURE,
  markdown: [
    `The invariant test tries every sequence of up to four of ${ACTIONS.length} actions (${SEQUENCES_CHECKED} sequences when all pass) and checks the rule after each step.`,
    `On the changed cart the first ${FAILED_INDEX} pass, and sequence ${FAILED_INDEX + 1}, ${FAILED_SEQUENCE.join(', ')}, leaves the total at ${FAILED_TOTAL}, expected ${FAILED_EXPECTED}.`,
  ].join(' '),
  steps: [
    { caption: `${SEQUENCES_CHECKED} sequences of up to four actions, one rule checked after every step.` },
    { caption: `The test tries them in order. On the changed cart, the first ${FAILED_INDEX} pass.` },
    { caption: `Sequence ${FAILED_INDEX + 1} breaks the rule: ${FAILED_SEQUENCE.join(', ')}.` },
    { caption: `The total is ${FAILED_TOTAL}, expected ${FAILED_EXPECTED}. The first failure is the shortest.` },
  ],
};

const VERSION_NAMES: Record<Version, string> = {
  before: 'Before the coupon',
  after: 'After the coupon change',
  fixed: 'After the fix',
  control: 'Control, broken on purpose',
};

function replayCell(version: Version): string {
  if (version === 'before') return 'the reference';
  const { same, of } = baselineMatches(version);
  if (same === of) return 'identical';
  return `${of - same} of ${of} lines differ`;
}

const checks: MatrixData = {
  kind: 'matrix',
  title: 'What each check catches',
  alt: 'Four versions of the cart against four checks: the invariant fails only on the changed cart, and the baseline replay differs only for the control.',
  source: FROM_CAPTURE,
  corner: 'Cart',
  columns: [...CHECKS.map((check) => check.name), 'Baseline replay'],
  rows: VERSIONS.map((version) => ({
    label: VERSION_NAMES[version],
    cells: [...CHECKS.map((check) => ({ text: passed(version, check.test) ? 'passes' : 'fails' })), { text: replayCell(version) }],
  })),
  steps: [
    { caption: 'Before the change, the coupon test fails: there is no coupon yet.', rows: 1, columns: 4 },
    { caption: 'After the change, every check written for the feature passes. The rule written first does not.', rows: 2, columns: 4, lit: [1] },
    { caption: 'After the fix, everything passes, and the baseline replays the same.', rows: 3, columns: 4, lit: [1] },
    { caption: 'The control, broken on purpose: the baseline test and its replay both catch it.', rows: 4, columns: 4, lit: [1] },
  ],
};

/** An event in a few words: its action and the item it moved, or the coupon it applied. */
function eventLabel(event: CapturedEvent): string {
  const action = event.action?.type ?? event.type;
  const item = event.changes?.find((change) => change.path.startsWith('Cart.items['));
  const itemId = ((item?.after ?? item?.before) as { id?: string } | undefined)?.id;
  if (itemId !== undefined) return `\`${action}\` ${itemId}`;
  const coupon = changeOf(event, 'Cart.coupon')?.after;
  return coupon === undefined ? `\`${action}\`` : `\`${action}\` ${String(coupon)}`;
}

function totalOf(event: CapturedEvent | undefined): string {
  const change = changeOf(event, 'Cart.total');
  return change === undefined ? 'no change' : `total ${String(change.before)} → ${String(change.after)}`;
}

function replayRows(scenario: string, reference: string, changed: string): MatrixRow[] {
  const changedEvents = eventsOfRun(changed);
  return eventsOfRun(reference).map((event, index) => ({
    label: `${scenario}: ${eventLabel(event)}`,
    cells: [{ text: totalOf(event) }, { text: totalOf(changedEvents[index]) }],
  }));
}

const replayed: MatrixData = {
  kind: 'matrix',
  title: 'The replay, line by line',
  alt: 'Cart events replayed before and after the change: identical for the baseline clicks, and differing in the last total for the coupon clicks.',
  source: FROM_CAPTURE,
  corner: 'Event',
  columns: ['Reference cart', 'Changed cart'],
  rows: [...replayRows('Baseline', 'baseline-before', 'baseline-after'), ...replayRows('Coupon', 'coupon-fixed', 'coupon-after')],
  steps: [
    { caption: 'The baseline, recorded on the cart before the change.', rows: 3, columns: 1 },
    { caption: 'Replayed on the changed cart: same events, same totals. Nothing that existed moved.', rows: 3, columns: 2 },
    { caption: 'The coupon path, fixed cart against changed cart: one line differs, the last total.', rows: 7, columns: 2, lit: [6] },
  ],
};

const run = CAPTURE.runs['coupon-after'];
const status = callOf(run, 'status').result as { connected: boolean; app: string; labels: Array<{ label: string; source: string; events: number }> };
const waited = eventsOfRun('coupon-after');
/** A change in a few words: `Cart.items[1] - antenna`, `Cart.total 5850 → 3350`. */
function changeWords(change: { path: string; before?: unknown; after?: unknown }): string {
  const named = (value: unknown) => (value as { id?: string } | null)?.id ?? JSON.stringify(value);
  if (!('before' in change)) return `${change.path} + ${named(change.after)}`;
  if (!('after' in change)) return `${change.path} - ${named(change.before)}`;
  return `${change.path} ${named(change.before)} → ${named(change.after)}`;
}

const waitLines = waited.map((event) => `${event.action?.type ?? event.type}: ${(event.changes ?? []).map(changeWords).join(', ')}`);
const { state } = callOf(run, 'get_state').result as { state: { items: unknown[]; total: number; coupon: string } };

const replayConsole: ConsoleData = {
  kind: 'console',
  title: 'The coupon path, replayed',
  alt: `An agent console: status, four clicks, a wait that returns the cart's ${waited.length} events with the last one leaving the total at ${FACTS.brokenTotal}, and get_state showing the same total with the coupon applied.`,
  source: FROM_CAPTURE,
  prompt: 'Replay add, add, apply ORBIT10, remove antenna, and show me what each write changed.',
  note: 'A script plays the user and the agent, not a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${status.connected}, "app": ${compactJson(status.app)},`,
        `  "labels": ${compactJson(status.labels.map(({ label, source }) => ({ label, source })))} }`,
      ],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '<cursor>', detail: 'changes', settleMs: 300 }),
      lines: waitLines,
      lit: [waitLines.length - 1, waitLines.length],
      trimmed: 'one line per event, its action and what it changed; ids, types and times left out',
    },
    {
      tool: 'get_state',
      args: compactJson({ path: 'Cart', depth: 3 }),
      lines: [`{ "state": { "items": ${compactJson(state.items)},`, `  "total": ${state.total}, "coupon": ${compactJson(state.coupon)} } }`],
      lit: [1, 2],
      trimmed: "the cart's functions left out",
    },
  ],
  steps: [
    { caption: 'The replay, as an agent would ask for it.', calls: 0 },
    { caption: 'status: the cart is reporting. Then four clicks.', calls: 1 },
    { caption: `The wait returns the ${waited.length} writes in order, each with what it changed.`, calls: 2 },
    { caption: `The last write, cart/removed, leaves the total at ${FACTS.brokenTotal}. One fuel cell less 10% is ${FACTS.fixedTotal}.`, calls: 2, isLit: true },
    { caption: `get_state agrees: ${FACTS.stateTotal} with the coupon applied.`, calls: 3, isLit: true },
  ],
};


export const VISUALS: Record<string, VisualData> = {
  writers,
  grid,
  checks,
  replay: replayed,
  console: replayConsole,
};
