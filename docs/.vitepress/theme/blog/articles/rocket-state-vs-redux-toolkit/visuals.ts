import codeLines from './captured/code-lines.json' with { type: 'json' };
import type { ConsoleData, DrawingData, VisualData } from '../../visuals/types.ts';
import { BOTH, changeLine, COUNTS, POD, REDUX, waitedEvents, type DispatchCount, type WaitedEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="rtk.console" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository. Calls made by a script, not by a model.';

// ------------------------------------------------------------- the same cart in two files

/** One line of a panel, and the pair it belongs to (0: the reducer, 1: the count, 2: the dispatch). */
export interface CodeLine {
  file: string;
  text: string;
  pair?: number;
}

/** The data of `SameSlice.vue`: the Redux Toolkit lines above, the pod lines under them. */
export interface SameSliceData extends DrawingData {
  toolkit: CodeLine[];
  pods: CodeLine[];
}

const sameSlice: SameSliceData = {
  kind: 'drawing',
  component: 'SameSlice',
  title: 'The same cart in two files',
  alt: 'Two code panels, a Redux Toolkit store and a Rocket State reducer pod, joined where the slice’s reducer, the count and the dispatch meet.',
  source: 'The lines of the files the capture ran, recipes/blog/rocket-state-vs-redux-toolkit.',
  toolkit: codeLines.toolkit as CodeLine[],
  pods: codeLines.pods as CodeLine[],
  markdown: '',
  steps: [
    { caption: 'A Redux Toolkit cart: a slice, a store, a selector and a dispatch.' },
    { caption: 'The slice’s reducer goes into a reducer pod unchanged.' },
    { caption: 'The selector becomes a computed pod that records what it read.' },
    { caption: 'The dispatch keeps the slice’s own action creator, and adds an origin.' },
    { caption: 'The slice does not move. The store, the provider and the selector are what you stop writing.' },
  ],
};
sameSlice.markdown = [
  '**Redux Toolkit**:',
  '```ts',
  ...sameSlice.toolkit.map((line) => line.text),
  '```',
  '**Rocket State**:',
  '```ts',
  ...sameSlice.pods.map((line) => line.text),
  '```',
].join('\n');

// ------------------------------------------------------------- what an agent reads from each

/** An event as two console lines: its type with its action and origin, then what woke it or what it changed. */
function eventLines(event: WaitedEvent): string[] {
  const head = [event.type];
  if (event.action !== undefined) head.push(`action ${event.action.type}`);
  if (event.origin !== undefined) head.push(`origin ${event.origin}`);
  const detail: string[] = [];
  if (event.triggeredBy !== undefined) detail.push(`triggeredBy ${event.triggeredBy.join(', ')}`);
  for (const change of event.changes ?? []) detail.push(changeLine(change));
  return [head.join('   '), ...(detail.length === 0 ? [] : [`  ${detail.join('   ')}`])];
}

/** A run's `wait_for_event` call as the console shows it; `isLit` lights all it returned. */
function entryOf(events: WaitedEvent[], trimmed: string, isLit: boolean): ConsoleData['entries'][number] {
  const lines = events.flatMap(eventLines);
  const entry = { tool: 'wait_for_event', args: '{ "since": "<cursor>", "detail": "changes" }', lines, trimmed };
  return isLit ? { ...entry, lit: [0, lines.length] } : entry;
}

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'What the session holds after one click',
  alt: 'Two event lists for the same cart click, one with two Redux events and one with a pod’s origin, the count worked out again and the badge run.',
  source: FROM_CAPTURE,
  prompt: 'What did the Add button do?',
  note: 'Calls made by a script, not by a model. Each cart is its own run.',
  entries: [
    entryOf(waitedEvents(REDUX), 'the Redux Toolkit cart’s run; ids and times left out', false),
    entryOf(waitedEvents(POD), 'the pod cart’s run; ids and times left out', true),
  ],
  steps: [
    { caption: 'One click, the same in both carts.', calls: 0 },
    { caption: 'The Redux reporter names the action and what it changed, and the selector’s count under a second label.', calls: 1 },
    { caption: 'The pod names the same action and what it changed.', calls: 2 },
    { caption: 'Only the pod’s events name the origin and what woke the count and the badge.', calls: 2, isLit: true },
  ],
};

// ------------------------------------------------------------- what runs on one dispatch

/** The data of `DispatchWork.vue`: what one dispatch ran in each. */
export interface DispatchWorkData extends DrawingData {
  rows: DispatchCount[];
  fields: number;
}

const [toolkitCount, podCount] = COUNTS;

const dispatchWork: DispatchWorkData = {
  kind: 'drawing',
  component: 'DispatchWork',
  title: 'What runs on one dispatch',
  alt: `Two rows of dots: after one cart action React Redux calls ${toolkitCount.fieldReads} field selectors and renders ${toolkitCount.countRenders} component, while pods call ${podCount.fieldReads} and render the same one.`,
  source: 'Counted in jsdom with React’s <Profiler>, from the capture. Counts, not timings.',
  markdown: COUNTS.map(
    (row) => `- ${row.label}: field readers that ran ${row.fieldReads}, field components re-rendered ${row.fieldRenders}, count component re-rendered ${row.countRenders}`,
  ).join('\n'),
  rows: [toolkitCount, podCount],
  fields: codeLines.fieldCount,
  steps: [
    { caption: 'Twenty components show other fields; one shows the cart’s item count. One cart/added.' },
    { caption: `React Redux runs every selector: ${toolkitCount.fieldReads} field reads, ${toolkitCount.countRenders} render.` },
    { caption: `Pods tell only the reader of the items: ${podCount.fieldReads} field reads, ${podCount.countRenders} render.` },
    { caption: 'Same renders. Fewer calls.' },
  ],
};

// ------------------------------------------------------------- one app, both libraries, one list

/** The data of `OneList.vue`: the mixed app's events, in order. */
export interface OneListData extends DrawingData {
  events: WaitedEvent[];
}

const oneList: OneListData = {
  kind: 'drawing',
  component: 'OneList',
  title: 'One app, both libraries, one list',
  alt: 'A Redux store and a pod in one app both feeding a single event list, with a Redux action followed by the pod’s origin, count and badge events.',
  source: FROM_CAPTURE,
  markdown: waitedEvents(BOTH)
    .map((event) => `1. ${eventLines(event).join(', ').replace(/\s+/g, ' ')}`)
    .join('\n'),
  events: waitedEvents(BOTH),
  steps: [
    { caption: 'One click. Redux keeps its reporter: the sign-in is an action.' },
    { caption: 'The pod reports through the same session, with its origin.' },
    { caption: 'Its count and its badge follow, each naming what woke it.' },
    { caption: 'One list, in the order they ran.' },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  sameSlice,
  console: agentConsole,
  dispatchWork,
  oneList,
};
