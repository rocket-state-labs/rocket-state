import type { DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { LISTED_FIRST, LISTED_LAST, MOVE_TO_CART } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="keepLibrary.oneClick" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const instrument: DrawingData = {
  kind: 'drawing',
  component: 'InstrumentNotOwn',
  title: 'Instrument, do not own',
  alt: 'A diagram of a store with a thin reporter attached that sends what changes to a session and an MCP client, with an optional pod below and nothing of it in production.',
  source: 'A diagram of how the parts connect, not a capture',
  markdown:
    'Your components read your store as before. A reporter clipped to the store sends what changes to the session, which runs in development only, and an MCP client reads it there. A pod is optional, for new code only, and reports into the same session. Behind one check, none of the reporting ships to production.',
  steps: [
    { caption: 'Your store keeps working as before.' },
    { caption: 'A reporter watches it.' },
    { caption: 'The client reads what changed.' },
    { caption: 'A pod is optional, and only for new code.' },
    { caption: 'Behind one check, none of the reporting ships.' },
  ],
};

const [podWrite, reaction, reduxWrite, zustandWrite] = MOVE_TO_CART;

const oneClick: DrawingData = {
  kind: 'drawing',
  component: 'OneClickTimeline',
  title: 'One click, three libraries, one timeline',
  alt: `A terminal shows ${MOVE_TO_CART.length} events from one click, from a pod, a reaction, a Redux store and a Zustand store, in the order the code ran them.`,
  source: FROM_CAPTURE,
  markdown: [
    `One click on "Move to cart" returned ${MOVE_TO_CART.length} events from one \`wait_for_event\` call, in this order:`,
    '',
    ...MOVE_TO_CART.map((event) => `- \`${event.type}\``),
    '',
    'Only the pod\'s write carries an `origin`; the Redux and Zustand events carry an `action`.',
  ].join('\n'),
  steps: [
    { caption: 'One click on "Move to cart".' },
    { caption: `The pod, origin ${String(podWrite.origin)}.` },
    { caption: `The reaction, woken by ${(reaction.triggeredBy ?? []).join(', ')}.` },
    { caption: `Redux, ${reduxWrite.action?.type ?? ''}.` },
    { caption: `Zustand, ${zustandWrite.action?.type ?? ''}.` },
    { caption: "Only the pod's write names who made it. The Redux and Zustand events name an action." },
  ],
};

const listedLine = (listed: Array<{ label: string; source: string }>) =>
  listed.map(({ label, source }) => `\`${label}\` (${source})`).join(', ');

const steps: DrawingData = {
  kind: 'drawing',
  component: 'ThreeSteps',
  title: 'Adoption in three steps',
  alt: 'Three panels show an app growing from two stores, to two stores with reporters and a client connected, then to two stores and one pod, each step adding one row of labels.',
  source: 'The labels: what the MCP server built from this repository listed, at the first and the last status of one run',
  markdown: `Step 1: a reporter on each store and one switch. Step 2: connect a client; \`status\` lists ${listedLine(LISTED_FIRST)}. Step 3, only if you want one: a pod; \`status\` lists ${listedLine(LISTED_LAST)}.`,
  steps: [
    { caption: 'Today: two stores, and nothing reported.' },
    { caption: 'Step 1: a reporter on each store, and one switch.' },
    { caption: 'Step 2: connect a client. It lists both stores.' },
    { caption: 'Step 3: a pod, only if you want one. It joins the same list.' },
  ],
};

const reports: MatrixData = {
  kind: 'matrix',
  title: 'What each source reports',
  alt: 'A matrix compares what Redux, Zustand and a pod report, with filled cells for what is reported and empty marks for what is not.',
  source: 'From the adapters\' pages and the capture above. The last row is from the engine\'s pages.',
  corner: 'What can be read',
  columns: ['Redux', 'Zustand', 'A pod'],
  rows: [
    { label: 'What changed, before and after', cells: [{ mark: 'yes' }, { mark: 'yes' }, { mark: 'yes' }] },
    {
      label: 'The action that caused it',
      cells: [{ text: 'the Redux action' }, { text: 'the name given to `set`' }, { text: "a reducer pod's action, an async pod's status" }],
    },
    { label: 'Who made the write', cells: [{ mark: 'no' }, { text: '`persist` and `reset` only' }, { text: 'the `origin()` you pass' }] },
    { label: 'What woke a reaction', cells: [{ mark: 'no' }, { mark: 'no' }, { text: '`triggeredBy`' }] },
    { label: 'Which component rendered', cells: [{ mark: 'no' }, { mark: 'no' }, { text: "documented in the engine's pages" }] },
  ],
  steps: [
    { caption: 'Every source reports what changed, and what each library calls the cause.', rows: 2, columns: 3 },
    { caption: 'Redux records what happened, not where it was dispatched from.', rows: 3, columns: 3, lit: [2] },
    { caption: 'What woke a reaction, and which component rendered: the engine reports them.', rows: 5, columns: 3, lit: [3, 4] },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  instrument,
  oneClick,
  steps,
  reports,
};
