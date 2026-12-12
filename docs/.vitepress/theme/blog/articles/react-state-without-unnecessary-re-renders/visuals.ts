import type { DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { ALL, BATCHING, countAt, MEMO_CHILDREN, SETUPS, type BatchLine, type StepCount } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="rerenders.grid" />`). */
const COUNTED = 'Counted in jsdom on React’s development build, from the capture. Counts of components that ran, not timings.';

// ------------------------------------------------------------- four reasons a component re-renders

const reasons: DrawingData = {
  kind: 'drawing',
  component: 'FourReasons',
  title: 'Four reasons a component re-renders',
  alt: 'A component with four incoming arrows (own state, parent render, context change, store change) where memo blocks only the parent arrow.',
  source: 'Conceptual, from React’s documentation of memo, useContext and useSyncExternalStore.',
  markdown: [
    '1. Its own state changed.',
    '2. Its parent rendered. React.memo can skip this one when the props are the same.',
    '3. A context it reads changed (Object.is). memo does not stop this one.',
    '4. A store snapshot it reads changed (Object.is).',
  ].join('\n'),
  steps: [
    { caption: 'Its own state changed: a useState or useReducer update in it.' },
    { caption: 'Its parent rendered: React runs the children of a component that rendered.' },
    { caption: 'A context it reads changed: a different value by Object.is.' },
    { caption: 'A store it subscribes to changed: a different snapshot by Object.is.' },
    { caption: 'memo can close this door: same props, the render is skipped.' },
    { caption: 'It cannot close this one: a new context value still gets through.' },
  ],
};

// ------------------------------------------------------------- one toggle, eight setups

/** The data of `EightTrees.vue`: what the toggle ran in each setup. */
export interface TreesData extends DrawingData {
  toggled: StepCount[];
  fewest: number;
}

const toggled = SETUPS.map((setup) => countAt(ALL, setup, 0));
const fewest = Math.min(...toggled.map((row) => row.total));

const trees: TreesData = {
  kind: 'drawing',
  component: 'EightTrees',
  title: 'Who ran: one toggle, eight setups',
  alt: `Eight copies of a todo-list component tree after one toggle, lit where components ran, from ${Math.max(...toggled.map((row) => row.total))} down to ${fewest}.`,
  source: COUNTED,
  markdown: toggled.map((row) => `- ${row.setup}: ${row.total} ran`).join('\n'),
  toggled,
  fewest,
  steps: [
    { caption: 'The same click in all eight: toggle todo 3.' },
    { caption: 'Each tree lights what ran, the shell, the header, the list, the badge and the rows.' },
    { caption: `The trees at ${fewest}: the header and the one row that changed.` },
  ],
};

// ------------------------------------------------------------- the results grid

const COLUMNS = ['Toggle one', 'Edit a title', 'Change theme', 'Finish 9', 'Shell re-renders, then with memo'];

const grid: MatrixData = {
  kind: 'matrix',
  title: 'Every setup, every step',
  alt: 'A grid of eight setups against five steps showing how many components ran, the narrowest setups lit.',
  source: COUNTED,
  corner: 'Setup',
  columns: COLUMNS,
  rows: SETUPS.map((setup) => ({
    label: `\`${setup}\``,
    cells: [0, 1, 2, 3].map((step) => ({ text: String(countAt(ALL, setup, step).total) })).concat({
      text: `${countAt(ALL, setup, 4).total} → ${countAt(MEMO_CHILDREN, setup, 4).total}`,
    }),
  })),
  steps: [
    { caption: 'Context: the count depends on how you wrote it.', rows: 4, columns: 4 },
    { caption: 'Selectors and pods: the fewest on the four state steps.', rows: 8, columns: 4, lit: [4, 6, 7] },
    { caption: 'A parent render runs the tree below it.', rows: 8, columns: 5, lit: [6] },
    { caption: 'memo on the shell’s children: 0 for all.', rows: 8, columns: 5, isQuiet: true },
  ],
};

// ------------------------------------------------------------- a parent render

/** The data of `ParentRender.vue`: the leaf setup's shell step, without and with memo. */
export interface ParentData extends DrawingData {
  without: StepCount;
  withMemo: StepCount;
}

const without = countAt(ALL, 'rocket-leaves', 4);
const withMemo = countAt(MEMO_CHILDREN, 'rocket-leaves', 4);

const parent: ParentData = {
  kind: 'drawing',
  component: 'ParentRender',
  title: 'A parent render, before and after a memo boundary',
  alt: `A component tree where a parent re-render lights all ${without.total} components below it, and the same tree with a memo boundary where ${withMemo.total} run.`,
  source: COUNTED,
  markdown: `- Without a boundary: ${without.total} ran (${without.counts.Header + without.counts.TodoList + without.counts.ThemeBadge} shell children, ${without.counts['Row fn runs']} row functions, ${without.counts['Checkbox leaf'] + without.counts['Title leaf']} leaves).\n- With React.memo on the shell’s children: ${withMemo.total} ran.`,
  without,
  withMemo,
  steps: [
    { caption: 'The shell re-renders for a useState nobody reads.' },
    { caption: `No state changed. Everything below ran: ${without.total}.` },
    { caption: `Same props, skipped: ${withMemo.total} with React.memo on the shell’s children.` },
  ],
};

// ------------------------------------------------------------- a batch, outside React

/** The data of `BatchStrip.vue`: the satellite's runs without and with launchPods(). */
export interface BatchData extends DrawingData {
  lines: BatchLine[];
}

const [nine, once] = BATCHING;

const batch: BatchData = {
  kind: 'drawing',
  component: 'BatchStrip',
  title: 'A batch, outside React',
  alt: `Nine writes shown with ${nine?.runs ?? 0} reactions without a batch and ${once?.runs ?? 0} inside a batch.`,
  source: 'Captured: a satellite that reads the open count, no components.',
  markdown: BATCHING.map((line) => `- ${line.label}: ran ${line.runs} time(s), saw ${JSON.stringify(line.seen)}`).join('\n'),
  lines: BATCHING,
  steps: [
    { caption: 'Nine writes, each finishing one open todo.' },
    { caption: `No batch: the satellite runs after each, ${nine?.runs ?? 0} times, and sees the count fall.` },
    { caption: `Inside launchPods(): it runs ${once?.runs ?? 0} time, and sees ${JSON.stringify(once?.seen ?? [])}.` },
    { caption: 'Same nine writes. Nine reactions, or one.' },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  reasons,
  trees,
  grid,
  parent,
  batch,
};
