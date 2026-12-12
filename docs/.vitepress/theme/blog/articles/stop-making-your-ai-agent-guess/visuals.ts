import { inWords } from '../capture.ts';
import type { DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { PROMPT } from './prompt.ts';
import { EVENTS, EXPRESS, EXPRESS_CHANGE, FIXED_TOTALS, STATE, TOTALS } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="guess.steps" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const prompt: DrawingData = {
  kind: 'drawing',
  component: 'PromptCard',
  title: 'The five-step prompt',
  alt: 'The five-step prompt as a card: the bug in brackets to fill in, five numbered steps, and a rule for when two patches fail.',
  markdown: ['```text', PROMPT, '```'].join('\n'),
  steps: [
    { caption: 'Fill in the brackets: what was done, what you expected, what happened.' },
    { caption: 'Steps 1 to 3 gather evidence. No application code changes yet.' },
    { caption: 'Steps 4 and 5 change only what the cause needs, then prove it.' },
    { caption: 'And a rule to stop when two patches fail.' },
  ],
};

const steps: DrawingData = {
  kind: 'drawing',
  component: 'FiveSteps',
  title: 'Five steps, one gate',
  alt: 'A five-step loop from reproduce to verify, with application edits locked until the fourth step and a return arrow for a failed fix.',
  source: 'Conceptual: the prompt above, drawn.',
  markdown: [
    'Five steps in a row, each with the guess it removes:',
    '1. Reproduce: a failing test, not "it seems wrong".',
    '2. Observe: what the app did, not reading the code for a cause.',
    '3. Hypothesize: rival causes ruled in or out, not the first plausible patch.',
    '4. Patch: only what the cause needs.',
    '5. Verify: a result you can check.',
    '',
    'Application edits are locked through step 3. A failed verify returns to step 2; after two failed patches, stop and report.',
  ].join('\n'),
  steps: [
    { caption: 'Show the failure.' },
    { caption: 'Show what the app did.' },
    { caption: 'Rule causes out.' },
    { caption: 'Smallest change. Only now may application code change.' },
    { caption: 'Prove it. If it is not fixed, observe again.' },
  ],
};

const chain: DrawingData = {
  kind: 'drawing',
  component: 'TickChain',
  title: 'Where did the tick get lost?',
  alt: `A chain from browser to store to page where the store holds the ticked box and the page still shows ${TOTALS.after.replace(/^Total /, '')}.`,
  source: FROM_CAPTURE,
  markdown: `The tick travels from the browser to the store, where \`${EXPRESS.action?.type}\` set \`${EXPRESS_CHANGE.path}\` from ${String(EXPRESS_CHANGE.before)} to ${String(EXPRESS_CHANGE.after)}, and \`get_state\` read \`express: ${String(STATE['Order.express'])}\`. The page still shows "${TOTALS.after}".`,
  steps: [
    { caption: 'The click reached the store.' },
    { caption: 'The store holds the right value.' },
    { caption: 'The page did not work the total out again.' },
  ],
};

const expressIndex = EVENTS.findIndex((event) => event.id === EXPRESS.id);

const events: MatrixData = {
  kind: 'matrix',
  title: 'Only the event that touched the tick',
  alt: `A table of the ${EVENTS.length} events since the cursor, where a path filter keeps the one that changed the express box, while the screen total stays at ${TOTALS.after.replace(/^Total /, '')}.`,
  source: FROM_CAPTURE,
  corner: 'Event',
  columns: ['What it changed', 'Touched Order.express'],
  rows: EVENTS.map((event) => ({
    label: `\`${event.action?.type ?? event.type}\``,
    cells: [{ text: event.changed.map((path) => `\`${path}\``).join(', ') }, { mark: event.changed.includes('Order.express') ? 'yes' : 'no' }],
  })),
  steps: [
    { caption: `${inWords(EVENTS.length)} events since the cursor.`, rows: EVENTS.length, columns: 1 },
    { caption: 'Filter: path Order.express.', rows: EVENTS.length, columns: 2 },
    { caption: `One touched the tick. The screen still says ${TOTALS.after.replace(/^Total /, '')}.`, rows: EVENTS.length, columns: 2, lit: [expressIndex] },
  ],
};

const suspects: MatrixData = {
  kind: 'matrix',
  title: 'Three suspects, two observations',
  alt: 'A table of three suspects for the wrong total, what the observation says of each, and the one that remains.',
  source: FROM_CAPTURE,
  corner: 'Suspect',
  columns: ['What the observation says', 'Verdict'],
  rows: [
    {
      label: 'The tick never reached the store',
      cells: [{ text: `\`${EXPRESS.action?.type}\` changed \`express\` from ${String(EXPRESS_CHANGE.before)} to ${String(EXPRESS_CHANGE.after)}` }, { text: 'Ruled out' }],
    },
    {
      label: 'The store holds a wrong value',
      cells: [{ text: `\`express\` is ${String(STATE['Order.express'])} and \`quantity\` is ${STATE['Order.quantity']}` }, { text: 'Ruled out' }],
    },
    {
      label: 'The page does not work the total out again',
      cells: [{ text: `The store says ${FIXED_TOTALS.after.replace(/^Total /, '')} is due and the screen says ${TOTALS.after.replace(/^Total /, '')}` }, { text: 'Remains' }],
    },
  ],
  steps: [
    { caption: 'Each suspect fits the screen.', rows: 3, columns: 0 },
    { caption: 'Hold each against what was read.', rows: 3, columns: 1 },
    { caption: 'Two are ruled out. The page remains.', rows: 3, columns: 2, lit: [2] },
  ],
};

const versions: DrawingData = {
  kind: 'drawing',
  component: 'BeforeAfter',
  title: 'Same events, different screen',
  alt: `Two panels with the same store event, one with a failing test and a total of ${TOTALS.after.replace(/^Total /, '')}, the other with a passing test and ${FIXED_TOTALS.after.replace(/^Total /, '')}.`,
  source: FROM_CAPTURE,
  markdown: `Before the patch: \`${EXPRESS.action?.type}\` (false to true), the test fails, the page shows "${TOTALS.after}". After it: the same event, the test passes, the page shows "${FIXED_TOTALS.after}". The patch adds \`order.express\` to the \`useMemo\` dependencies.`,
  steps: [
    { caption: 'Before: the event, a failing test, the old total.' },
    { caption: 'The patch adds one dependency.' },
    { caption: 'Same events. The page is what changed.' },
  ],
};

export const VISUALS: Record<string, VisualData> = { prompt, steps, chain, events, suspects, versions };
