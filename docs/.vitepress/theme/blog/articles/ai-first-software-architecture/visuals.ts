import { callOf } from '../capture.ts';
import type { ConsoleData, DrawingData, TimelineData, TimelineRun, VisualData } from '../../visuals/types.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import { AFTER, BEFORE, NAMED, type Shape } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="architecture.timeline" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const shapes: DrawingData = {
  kind: 'drawing',
  component: 'ThreeShapes',
  title: 'The same app in three shapes',
  alt: 'Three columns showing one store with anonymous writes, the same store with named writes, and two small stores with one meaning per field.',
  source: 'Conceptual, with the labels of the example files and their events',
  markdown:
    'One store, anonymous writes: the catalog and the cart both write `Shop.selected`, which the product page reads. One store, named writes: the same, each write named. Small domains: `Catalog.selectedProductId` and `Cart.inspectedLine`, and the product page reads the catalog alone.',
  steps: [
    { caption: 'The writes carry no name.' },
    { caption: 'Names say who. The page is still wrong.' },
    { caption: 'The inspector cannot write the field the page reads.' },
  ],
};

/** A change as the timeline writes it, short enough for events 200 ms apart: `selected → 0`. */
function shortChange(change: { path: string; before?: unknown; after?: unknown }): string {
  const path = change.path.replace(/^[^.[]+\.?/, '');
  const value = (shown: unknown) => (typeof shown === 'string' ? shown : JSON.stringify(shown));
  if (!('after' in change)) return `- ${path}`;
  if (!('before' in change)) return `+ ${path}`;
  return `${path} → ${value(change.after)}`;
}

function timelineRun(shape: Shape, label: string): TimelineRun {
  return {
    label,
    events: shape.events.map((event, index) => ({
      at: event.msSinceSessionStart,
      label: event.action?.type ?? event.type,
      changes: (event.changes ?? []).map(shortChange),
      badge: shape.titles[index] ?? '',
      isCulprit: shape === BEFORE && shape.titles[index] !== shape.titles[0],
    })),
  };
}

const times = [...BEFORE.events, ...AFTER.events].map((event) => event.msSinceSessionStart);
const firstAt = Math.min(...times);
const lastAt = Math.max(...times);

const timeline: TimelineData = {
  kind: 'timeline',
  title: 'One store against two, the same three actions',
  alt: 'Two event timelines for the same product page, one with a single unlabelled lane ending in "Product not found" and one with two named lanes ending on "Fuel cell".',
  source: `${FROM_CAPTURE}: two runs, each with its own events and page titles`,
  unit: 'ms',
  from: Math.floor((firstAt - 80) / 10) * 10,
  to: Math.ceil((lastAt + 80) / 10) * 10,
  runs: [timelineRun(BEFORE, 'One store'), timelineRun(AFTER, 'Two stores')],
  steps: [
    { caption: 'Right values, in order. Who wrote the number?', reached: [BEFORE.events.length, 0] },
    { caption: "Each write has an owner, and the page does not read the inspector's field.", reached: [BEFORE.events.length, AFTER.events.length], focus: 2 },
  ],
};

const privacy: DrawingData = {
  kind: 'drawing',
  component: 'PrivacyLine',
  title: 'Where the privacy line can be drawn',
  alt: 'Three stores and three ways to keep data from an agent: no label, a hidden key, or leaving the whole store out.',
  source: 'Conceptual: the rules are from the documentation, and no data is shown',
  markdown:
    'A store with no label is never sent. A value under a key on the list (such as `accessToken`) is kept in the app and reported as `Redacted`; a value under a name not on the list is sent. A session started with `except: [\'Payment\']` leaves that whole store out: its values never leave the page.',
  steps: [
    { caption: 'A store with no label is never sent.' },
    { caption: 'A value under a listed key, such as accessToken, stays in the app.' },
    { caption: 'The match is by key name: a secret under another name is sent.' },
    { caption: 'The sturdy boundary is a domain, not a key name.' },
  ],
};

/** A run's console: the status call, then the events of the three actions, one line each. */
function consoleOf(shape: Shape, title: string, lit: boolean): ConsoleData {
  const status = callOf(shape.run, 'status').result as { connected: boolean; app: string; cursor: string };
  const waited = callOf(shape.run, 'wait_for_event');
  const lines = ['{ "events": ['];
  let litRange: [number, number] = [0, 0];
  shape.events.forEach((event, index) => {
    const { id: _id, msSinceSessionStart: _time, changes, ...head } = event;
    const close = index === shape.events.length - 1 ? ' }' : ' },';
    const start = lines.length;
    lines.push(`  ${compactJson(head).slice(0, -2)},`, `    "changes": ${compactJson(changes)}${close}`);
    if (index === 2) litRange = lit ? [start, start + 1] : [start, start + 2];
  });
  lines.push('] }');
  return {
    kind: 'console',
    title,
    alt: `An agent's console: a status call and a wait_for_event call, and the three events of the shopper's actions${lit ? ', the third one\'s action lit' : ''}.`,
    source: FROM_CAPTURE,
    prompt: "Why does the product page say 'Product not found'?",
    note: 'Calls made by a script of ours over MCP, the way a client makes them.',
    entries: [
      {
        tool: 'status',
        args: '{}',
        lines: [
          `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)},`,
          `  "cursor": ${compactJson(status.cursor)} }`,
        ],
        trimmed: 'the rest of status left out',
      },
      { tool: 'wait_for_event', args: compactJson(waited.args), lines, lit: litRange, trimmed: 'ids, times and the cursor left out' },
    ],
    steps: [
      { caption: 'The question, as a reader would ask it.', calls: 0 },
      { caption: 'status: the cursor marks now. The shopper then acts three times.', calls: 1 },
      { caption: 'wait_for_event: three events, the right values, in order.', calls: 2 },
      lit
        ? { caption: `With a name on each write, the third event says who wrote the number: ${shape.events[2].action?.type}.`, calls: 2, isLit: true }
        : { caption: 'None of them names the feature that wrote the number.', calls: 2, isLit: true },
    ],
  };
}

export const VISUALS: Record<string, VisualData> = {
  shapes,
  timeline,
  privacy,
  consoleAnonymous: consoleOf(BEFORE, 'The agent asks: one store, anonymous writes', false),
  consoleNamed: consoleOf(NAMED, 'The same, each write named', true),
};
