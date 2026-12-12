import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { changeLine, COUNTED, HELD, LEGEND_EVENTS, LIBRARIES, POD_EVENTS, STEPS, type Held, type StepResult, type WaitedEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="legend.writes" />`). */

// ------------------------------------------------------------- eleven writes, three libraries

/** The data of `ElevenWrites.vue`: what each write did in each app. */
export interface ElevenWritesData extends DrawingData {
  libraries: string[];
  results: StepResult[];
}

/** What one write lit, in words: `the name leaf`, `row 3 and the "left" count`. */
export function whatLit(result: StepResult): string {
  const parts: string[] = [];
  if (result.others.includes('commit:Header.name')) parts.push('the name leaf');
  if (result.others.includes('render:ThemeBadge')) parts.push('the theme badge');
  const rows = result.rows;
  if (rows.length > 0) parts.push(`${rows.length === 1 ? 'row' : 'rows'} ${rows.join(' and ')}`);
  const leaves = result.titles.filter((id) => !rows.includes(id));
  if (leaves.length > 0) parts.push(`the title leaf of todo ${leaves.join(' and ')}`);
  if (result.others.includes('render:Remaining')) parts.push('the “left” count');
  if (parts.length === 0) return 'nothing';
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const resultOf = (library: string, step: number) => COUNTED.find((row) => row.library === library && row.step === step);

/** The caption of a write: what it lit, in all three, or what one app lit beside it. */
function captionOf(step: number): string {
  const [first, ...others] = LIBRARIES.map((library) => resultOf(library, step));
  if (first === undefined) return '';
  const head = `${step}. ${first.title}: ${whatLit(first)}`;
  const extras = others.flatMap((other) => {
    if (other === undefined) return [];
    const rows = other.rows.filter((id) => !first.rows.includes(id));
    const leaves = other.titles.filter((id) => !first.titles.includes(id) && !rows.includes(id));
    const parts = [...(rows.length > 0 ? [`row ${rows.join(' and ')}`] : []), ...(leaves.length > 0 ? [`the title leaf of todo ${leaves.join(' and ')}`] : [])];
    return parts.length === 0 ? [] : [`${other.library} also committed ${parts.join(' and ')}`];
  });
  if (extras.length === 0) return `${head}, in all three.`;
  return `${head}; ${extras.join('; ')}.`;
}

const elevenWrites: ElevenWritesData = {
  kind: 'drawing',
  component: 'ElevenWrites',
  title: 'Eleven writes, three libraries',
  alt: 'A wireframe of the todo app for each library, lighting the parts that rendered for each of eleven writes.',
  source: 'Counted in jsdom with component counters and React’s <Profiler>, from the capture. Counts, not timings.',
  markdown: STEPS.map((_, index) => `- ${captionOf(index + 1)}`).join('\n'),
  libraries: LIBRARIES,
  results: COUNTED,
  steps: [
    ...STEPS.map((_, index) => ({ caption: captionOf(index + 1) })),
    { caption: 'Across all eleven writes, the list and the app did not render again.' },
  ],
};

// ------------------------------------------------------------- a held object

/** The data of `HeldObject.vue`: what a write did to a held object, in Legend-State and in Rocket State. */
export interface HeldData extends DrawingData {
  legend: Held;
  rocket: Held;
  others: Held[];
}

const [rocketHeld, legendHeld, ...otherHeld] = HELD;

const held: HeldData = {
  kind: 'drawing',
  component: 'HeldObject',
  title: 'What a write does to a held object',
  alt: 'Two trees: in one a held object changes in place, in the other a new object is built and the settings branch is shared.',
  source: 'Captured: the same lines run on each library.',
  markdown: HELD.map(
    (entry) =>
      `- ${entry.library}: before.user.name is ${entry.beforeName}; after === before: ${entry.isSameRoot}; after.user === before.user: ${entry.isSameUser}; after.settings === before.settings: ${entry.isSameSettings}`,
  ).join('\n'),
  legend: legendHeld,
  rocket: rocketHeld,
  others: otherHeld,
  steps: [
    { caption: 'Both hold the value of the state before a write: before = state$.get().' },
    { caption: `${legendHeld.library}: state$.user.name.set('Grace') changes the object held. before.user.name is now ${legendHeld.beforeName}.` },
    { caption: `${rocketHeld.library}: the write builds a new root and a new user, and shares settings. before.user.name is still ${rocketHeld.beforeName}.` },
    { caption: `${otherHeld.map((entry) => entry.library).join(', ')} does as ${legendHeld.library}. In Rocket State, === tells a changed value from an unchanged one.` },
  ],
};

// ------------------------------------------------------------- what the agent reads from each

function eventLines(event: WaitedEvent): string[] {
  const head = [event.type];
  if (event.origin !== undefined) head.push(`origin ${event.origin}`);
  const detail: string[] = [];
  if (event.triggeredBy !== undefined) detail.push(`triggeredBy ${event.triggeredBy.join(', ')}`);
  for (const change of event.changes ?? []) detail.push(changeLine(change));
  return [head.join('   '), ...(detail.length === 0 ? [] : [`  ${detail.join('   ')}`])];
}

const podLines = POD_EVENTS.flatMap(eventLines);

const agent: ConsoleData = {
  kind: 'console',
  title: 'What the agent reads from each',
  alt: 'A console showing a Legend-State event with what changed and no action, and a Rocket State event with an origin and a reaction naming its trigger.',
  source: 'Captured from the MCP server built from this repository, in one session.',
  prompt: 'What did adding the fuel cell do, in the cart and in the wishlist?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    { tool: 'wait_for_event', args: '{ "detail": "changes" }', lines: LEGEND_EVENTS.flatMap(eventLines), trimmed: 'the Legend-State cart; the computed count’s event left out' },
    { tool: 'wait_for_event', args: '{ "detail": "changes" }', lines: podLines, lit: [0, podLines.length], trimmed: 'the pod wishlist' },
  ],
  steps: [
    { caption: 'One session reads an observable through its adapter and a pod.', calls: 0 },
    { caption: 'The adapter says what changed in the observable. Legend-State names no action, so the event has none.', calls: 1 },
    { caption: 'The pod says what changed too.', calls: 2 },
    { caption: 'The engine also says who wrote it and what it woke.', calls: 2, isLit: true },
  ],
};

// ------------------------------------------------------------- where each fits best

const yes = { mark: 'yes' as const };

const choose: MatrixData = {
  kind: 'matrix',
  title: 'Where each fits best',
  alt: 'A matrix of app needs against what each library offers for each, by each library’s documentation.',
  source: 'Conceptual: from each library’s documentation, the guide “Coming from Legend-State” and the stored bundle sizes.',
  corner: 'Your app needs',
  columns: ['Legend-State', 'Rocket State'],
  rows: [
    { label: 'Only what changed to render', cells: [yes, yes] },
    { label: 'Offline-first, synced with a server', cells: [{ text: 'its sync engine' }, { text: 'reads it with `useSyncedPod()`' }] },
    { label: 'Derived values you can write to', cells: [{ text: 'built in' }, { text: 'a recipe: `linked()`' }] },
    { label: 'Values compared by `===` (`React.memo`, undo)', cells: [{ text: 'one object, changed in place' }, yes] },
    {
      label: 'An agent that reads origins and what woke each reaction',
      cells: [{ text: 'origins `sync` and `persist`' }, { text: 'any origin, and what woke each reaction' }],
    },
    {
      label: 'The smallest React bindings',
      cells: [{ text: 'Legend-State 2' }, { text: 'carry concurrent-render safety and granular rows' }],
    },
  ],
  steps: [
    { caption: 'Both render only what changed: that does not decide it.', rows: 1, columns: 2, lit: [0] },
    { caption: 'Sync and writable computeds are Legend-State’s; Rocket State reads its sync and has a recipe for writable ones.', rows: 3, columns: 2, lit: [1, 2] },
    { caption: 'Values that never change under you, and an agent that reads causes, are reasons to try Rocket State.', rows: 5, columns: 2, lit: [3, 4] },
    { caption: 'Legend-State 2’s React bindings are smaller; Rocket State’s carry the engine’s per-field subscriptions.', rows: 6, columns: 2, lit: [5] },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  writes: elevenWrites,
  held,
  agent,
  choose,
};
