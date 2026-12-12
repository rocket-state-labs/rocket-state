import type { DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { ADDED_GZIP, meanOf, ROWS, type BenchRow } from './figures.ts';
import {
  changeLine,
  COMPONENTS,
  COUNTED,
  countOf,
  POD_EVENTS,
  STORE_EVENTS,
  VARIANT_NAMES,
  WRITES,
  type CountedWrite,
  type WaitedEvent,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="zustand.grid" />`). */
const COUNTED_IN_JSDOM = 'Counted in jsdom on React’s development build, from the capture. Counts, not timings.';

// ------------------------------------------------------------- one write, two routes

/** The data of `OneWrite.vue`: one write's counts in Zustand with selectors and in pods. */
export interface OneWriteData extends DrawingData {
  write: string;
  zustand: CountedWrite;
  pods: CountedWrite;
}

const RENAME = 'rename the user';
const renameA = countOf('A', RENAME);
const renameC = countOf('C', RENAME);

const oneWrite: OneWriteData = {
  kind: 'drawing',
  component: 'OneWrite',
  title: 'One write, two routes',
  alt: `Two columns of components after one write; both render ${renameA.ran.length} component, Zustand runs ${renameA.computeCalls} computing selectors and pods run ${renameC.computeCalls}.`,
  source: COUNTED_IN_JSDOM,
  markdown: [
    `- **Zustand, selectors**, after “${RENAME}”: rendered ${renameA.ran.join(', ')}; computing selectors that ran: ${renameA.computeCalls}.`,
    `- **Pods**, after “${RENAME}”: rendered ${renameC.ran.join(', ')}; computing functions that ran: ${renameC.computeCalls}.`,
  ].join('\n'),
  write: RENAME,
  zustand: renameA,
  pods: renameC,
  steps: [
    { caption: `The write: ${RENAME}.` },
    { caption: `In Zustand the store tells every subscriber, and the two selectors that compute run again: same answer. Pods tell only the reader of user.name.` },
    { caption: `Both render ${renameA.ran.join(', ')}, and only it: ${renameA.ran.length} rendered, ${renameA.computeCalls} ran, against ${renameC.ran.length} rendered, ${renameC.computeCalls} ran.` },
    { caption: 'Selectors already stop the extra renders. They still run.' },
  ],
};

// ------------------------------------------------------------- the render grid

/** The data of `RenderGrid.vue`: every write of every variant. */
export interface RenderGridData extends DrawingData {
  writes: string[];
  rows: CountedWrite[];
}

const grid: RenderGridData = {
  kind: 'drawing',
  component: 'RenderGrid',
  title: 'Who rendered, five writes, three carts',
  alt: 'A grid showing which of five components rendered for each of five writes in Zustand with selectors, Zustand with no selector, and pods.',
  source: COUNTED_IN_JSDOM,
  markdown: WRITES.map(
    (write) =>
      `- ${write}: ${(['A', 'B', 'C'] as const)
        .map((variant) => `${VARIANT_NAMES[variant]} rendered ${countOf(variant, write).ran.join(', ') || 'nothing'}`)
        .join('; ')}.`,
  ).join('\n'),
  writes: WRITES,
  rows: COUNTED,
  steps: WRITES.map((write, index) => ({
    caption:
      index === WRITES.length - 1
        ? `${write}: selectors and pods render nothing. A bare hook subscribes to everything.`
        : `${write}: ${countOf('A', write).ran.join(' and ')} in A and C; all ${COMPONENTS.length} in B.`,
  })),
};

// ------------------------------------------------------------- the scorecard

/** The data of `Scorecard.vue`: every stored row against Zustand, and what each adds to the app. */
export interface ScorecardData extends DrawingData {
  rows: BenchRow[];
  added: { rocket: number; zustand: number };
}

const GROUPS: Array<[BenchRow['kind'], string]> = [
  ['duration', 'Speed'],
  ['memory', 'Memory'],
  ['startup', 'Startup'],
  ['size', 'Size'],
];

/** The report's verdict, worded as what the row shows: which library's mean is lower. */
function verdictWords(verdict: string): string {
  if (verdict === 'behind') return 'Zustand lower';
  if (verdict === 'behind (within noise)') return 'Zustand lower, within noise';
  return verdict;
}

const scorecard: ScorecardData = {
  kind: 'drawing',
  component: 'Scorecard',
  title: 'Every stored row against Zustand',
  alt: `A chart of ${ROWS.length} benchmark rows comparing Rocket State and Zustand, with Rocket State ahead on speed and most of memory, and Zustand’s mean lower on startup and size.`,
  source: 'The repository’s stored benchmark (benchmarks/comparison.json): one machine, the project’s own run. Lower is better.',
  markdown: GROUPS.map(([kind, heading]) =>
    [
      `**${heading}** (Rocket State / Zustand, lower is better):`,
      ...ROWS.filter((row) => row.kind === kind).map(
        (row) => `- ${row.name}: ${meanOf(row.rocket)} / ${meanOf(row.zustand)} ${row.unit}, ${verdictWords(row.verdict)}`,
      ),
    ].join('\n'),
  )
    .concat(`**Added to the same app, gzip**: Rocket State ${ADDED_GZIP.rocket.toLocaleString('en-US')} B, Zustand ${ADDED_GZIP.zustand.toLocaleString('en-US')} B.`)
    .join('\n\n'),
  rows: ROWS,
  added: ADDED_GZIP,
  steps: [
    { caption: 'Speed: the orange bars, Rocket State’s, end first on every row.' },
    { caption: 'Memory: ahead on all but ready memory, the page before any row exists.' },
    { caption: 'Startup and size: Zustand’s bars end first; Rocket State’s extra bytes are its engine.' },
    { caption: 'What each adds to the same app, in gzip. The project’s own benchmark, the stored run, one machine.' },
  ],
};

// ------------------------------------------------------------- three ways in

const ways: MatrixData = {
  kind: 'matrix',
  title: 'Three ways in',
  alt: 'Three lanes: staying on Zustand, adding the adapter, and trying pods on one screen, with what each changes and what an agent reads.',
  source: 'Conceptual: what each step changes, from the guide “Coming from Zustand” and the Zustand library pages.',
  corner: 'If you',
  columns: ['What changes in the app', 'What a connected agent reads'],
  rows: [
    { label: 'Stay on Zustand', cells: [{ text: 'nothing' }, { text: 'nothing' }] },
    {
      label: 'Keep Zustand, add the adapter',
      cells: [{ text: 'one middleware, one development-only line' }, { text: 'each write, with the name `set` was given' }],
    },
    {
      label: 'Try pods on one screen',
      cells: [{ text: 'one store becomes a pod, with a bridge' }, { text: 'the store’s events and the pods’, with origins and what each change woke' }],
    },
  ],
  steps: [
    { caption: 'Staying changes nothing; the adapter and pods each add one thing.', rows: 1, columns: 2 },
    { caption: 'The adapter adds an agent’s view, and moves nothing.', rows: 2, columns: 2, lit: [1] },
    { caption: 'Pods on one screen sit beside the store, and both report to one session.', rows: 3, columns: 2, lit: [2] },
    { caption: 'Each step works on its own.', rows: 3, columns: 2, isQuiet: true },
  ],
};

// ------------------------------------------------------------- one coupon, two reports

/** The data of `CouponRoutes.vue`: the coupon's events, the store's and the pods'. */
export interface CouponData extends DrawingData {
  store: WaitedEvent[];
  pods: WaitedEvent[];
}

const eventMarkdown = (event: WaitedEvent) => {
  const parts = [`\`${event.type}\``];
  if (event.origin !== undefined) parts.push(`origin \`${event.origin}\``);
  if (event.triggeredBy !== undefined) parts.push(`triggeredBy \`${event.triggeredBy.join(', ')}\``);
  for (const change of event.changes ?? []) parts.push(`\`${changeLine(change)}\``);
  if (event.action === undefined && event.type.startsWith('zustand/')) parts.push('no action');
  return `1. ${parts.join(', ')}`;
};

const [podCart, podTotal, podLabel] = POD_EVENTS;

const coupon: CouponData = {
  kind: 'drawing',
  component: 'CouponRoutes',
  title: 'One coupon, two reports',
  alt: 'One coupon write shown as a single Zustand event and as a chain of three pod events, from one run.',
  source: 'Captured from the MCP server built from this repository, in one run. Calls made by a script, not by a model.',
  markdown: `Through the adapter:\n\n${STORE_EVENTS.map(eventMarkdown).join('\n')}\n\nAs pods:\n\n${POD_EVENTS.map(eventMarkdown).join('\n')}`,
  store: STORE_EVENTS,
  pods: POD_EVENTS,
  steps: [
    { caption: `The adapter reports the store: ${STORE_EVENTS[0]?.type ?? ''}, what changed, and no action, because none was given.` },
    { caption: `The pod reports the write, and who made it: ${podCart?.origin ?? ''}.` },
    { caption: `The total read ${podTotal?.triggeredBy?.join(', ') ?? ''}, so it was worked out again: ${changeLine(podTotal?.changes?.[0] ?? { path: '' })}.` },
    { caption: `The component that reads the total woke: ${podLabel?.type ?? ''}.` },
    { caption: 'The adapter reports the store. Pods also report what the change woke.' },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  oneWrite,
  grid,
  scorecard,
  ways,
  coupon,
};
