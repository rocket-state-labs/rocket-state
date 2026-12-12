import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import {
  ADDED,
  AFTER_ADD_PAGE,
  BEFORE_PAGE,
  BUG_STATE,
  FIXED_EVENT,
  FIXED_SAVED_PAGE,
  FIXED_STATE,
  SAVED_PAGE,
  SAVE_WAIT,
  STATUS,
  callIn,
  pageLine,
  textOf,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="browser.lanes" />`). */
const RECORDED = 'Recorded by hand from a Claude Code session: a model chose every call';

const savedMessage = textOf(pageLine(SAVED_PAGE, 'status'));
const emptyNote = JSON.stringify(BUG_STATE.giftNote);
const savedNote = JSON.stringify(FIXED_STATE.giftNote);
const itemsBefore = textOf(pageLine(BEFORE_PAGE, 'generic'));
const itemsAfter = textOf(pageLine(AFTER_ADD_PAGE, 'generic'));
const change = (event: typeof ADDED) => (event.changes ?? []).map((one) => `${one.path} ${'before' in one ? `${JSON.stringify(one.before)} → ` : '+ '}${JSON.stringify(one.after)}`).join(', ');

const lanes: DrawingData = {
  kind: 'drawing',
  component: 'TwoLanes',
  title: 'The same click, two lanes',
  alt: 'A two-lane timeline of one click: the browser lane shows the page saying the note was saved while the state lane shows no event and an empty gift note.',
  source: RECORDED,
  markdown: [
    '| | Browser lane | State lane |',
    '| :-- | :-- | :-- |',
    `| Before the clicks | the page reads \`${itemsBefore}\` | \`status\`: a cursor, \`${STATUS.cursor}\` |`,
    `| Click "Add fuel cell" | \`${itemsAfter}\` | \`${ADDED.action?.type ?? ''}\` at ${ADDED.msSinceSessionStart} ms, \`${change(ADDED)}\` |`,
    `| Click "Save gift note" | \`status "${savedMessage}"\` | \`wait_for_event\`: \`events: []\`, \`timedOut: ${String((SAVE_WAIT.result as { timedOut: boolean }).timedOut)}\` |`,
    `| Then | | \`get_state\`: \`giftNote: ${emptyNote}\` |`,
  ].join('\n'),
  steps: [
    { caption: 'Before the clicks: a cursor.' },
    { caption: 'A click that reaches the state.' },
    { caption: 'Click: Save gift note.' },
    { caption: 'The page: saved.' },
    { caption: 'The state: no event.' },
    { caption: 'The page and the state disagree.' },
  ],
};

const fix: MatrixData = {
  kind: 'matrix',
  title: 'The fix, before and after',
  alt: 'Before the fix the page says saved while the state is empty; after the fix the page says saved and the state holds the note.',
  source: `${RECORDED}; two runs, no ids shown`,
  corner: '',
  columns: ['Before the fix', 'After the fix'],
  rows: [
    { label: 'Page', cells: [{ text: `\`${savedMessage}\`` }, { text: `\`${textOf(pageLine(FIXED_SAVED_PAGE, 'status'))}\`` }] },
    {
      label: 'State',
      cells: [
        { text: `no event, \`giftNote\` ${emptyNote}` },
        { text: `\`${FIXED_EVENT.action?.type ?? ''}\`, \`giftNote\` ${JSON.stringify((FIXED_EVENT.changes ?? [])[0]?.before)} → ${savedNote}` },
      ],
    },
  ],
  steps: [
    { caption: 'Before the fix: the page says saved, and the state never changed.', rows: 2, columns: 1 },
    { caption: 'The change: write the note, then show the message.', rows: 2, columns: 1, isQuiet: true },
    { caption: 'After the fix: page and state agree.', rows: 2, columns: 2, lit: [1] },
  ],
};

const test: MatrixData = {
  kind: 'matrix',
  title: 'The test splits the same way',
  alt: 'The same test failing on the store check before the fix and passing both checks after it.',
  source: 'Held by the test beside the example; jsdom stands in for the browser',
  corner: 'Check',
  columns: ['Before the fix', 'After the fix'],
  rows: [
    { label: `Page says ${savedMessage}`, cells: [{ mark: 'yes' }, { mark: 'yes' }] },
    { label: 'Store holds the note', cells: [{ text: `no: ${emptyNote.replace(/"/g, "'")} against ${savedNote.replace(/"/g, "'")}` }, { mark: 'yes' }] },
  ],
  steps: [
    { caption: 'Before the fix, the first check passes.', rows: 1, columns: 1 },
    { caption: 'The message was right; the store was empty.', rows: 2, columns: 1, lit: [1] },
    { caption: 'After the fix, both checks pass.', rows: 2, columns: 2 },
  ],
};

const enough: DrawingData = {
  kind: 'drawing',
  component: 'BrowserEnough',
  title: 'When the browser is enough',
  alt: `A page counter changing from ${itemsBefore} to ${itemsAfter} beside the matching state event.`,
  source: RECORDED,
  markdown: `The page went from \`${itemsBefore}\` to \`${itemsAfter}\` after the click on "Add fuel cell". The state event, \`${ADDED.action?.type ?? ''}\` with \`${change(ADDED)}\`, confirmed it.`,
  steps: [
    { caption: 'The click on Add fuel cell.' },
    { caption: 'The page answers: the click worked.' },
    { caption: 'The state tool names the action; the question was already answered.' },
  ],
};

const which: MatrixData = {
  kind: 'matrix',
  title: 'Which tool for which question (a sketch)',
  alt: 'A matrix assigning each debugging question to the browser tool, the state tool, or both.',
  source: 'Conceptual',
  corner: 'The question',
  columns: ['Browser tool', 'State tool', 'Both'],
  rows: [
    { label: 'What is on the screen, and can the user reach it?', cells: [{ mark: 'yes' }, { mark: 'no' }, { mark: 'no' }] },
    { label: 'What did the page print, and what did it request?', cells: [{ mark: 'yes' }, { mark: 'no' }, { mark: 'no' }] },
    { label: 'What does this component hold right now?', cells: [{ text: 'with React DevTools for agents' }, { mark: 'no' }, { mark: 'no' }] },
    { label: 'Did the click write to the state, and under which action?', cells: [{ mark: 'no' }, { mark: 'yes' }, { mark: 'no' }] },
    { label: 'The page says it worked: did the state change?', cells: [{ mark: 'no' }, { mark: 'no' }, { text: 'then read the code' }] },
  ],
  steps: [
    { caption: 'The screen: the browser tool.', rows: 1, columns: 3 },
    { caption: 'What the page printed and requested: the browser tool.', rows: 2, columns: 3 },
    { caption: 'A component: the browser tool, with React DevTools for agents.', rows: 3, columns: 3 },
    { caption: 'A write and its action: the state tool.', rows: 4, columns: 3 },
    { caption: 'A page that says it worked: both, then the code.', rows: 5, columns: 3, lit: [4] },
  ],
};

const statusLines = [
  `{ "connected": ${compactJson(STATUS.connected)}, "app": ${compactJson(STATUS.app)},`,
  `  "cursor": ${compactJson(STATUS.cursor)},`,
  `  "labels": ${compactJson(STATUS.labels.map(({ label, source }) => ({ label, source })))} }`,
];
const stateLines = (state: Record<string, unknown>) => [
  '{ "path": "Cart", "state": {',
  `    "items": ${compactJson(state.items)},`,
  `    "giftNote": ${compactJson(state.giftNote)}, … } }`,
];

const calls: ConsoleData = {
  kind: 'console',
  title: 'The state calls of the session',
  alt: `The session's state calls: status, a wait after Add fuel cell with the ${ADDED.action?.type ?? ''} event, a wait after Save gift note that timed out, and get_state with giftNote ${emptyNote}.`,
  source: RECORDED,
  prompt: 'The page says "Gift note saved". Did the note reach the state?',
  note: 'Recorded by hand from a Claude Code session.',
  entries: [
    { tool: 'status', args: '{}', lines: statusLines, trimmed: 'the rest of status left out' },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '…', detail: 'changes' }),
      lines: [`{ "events": [{ "action": ${compactJson(ADDED.action)},`, `    "changes": ${compactJson(ADDED.changes)} }] }`],
      trimmed: 'after "Add fuel cell"; the id, the time and the cursor left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '…', detail: 'changes', timeoutMs: (SAVE_WAIT.args as { timeoutMs?: number }).timeoutMs }),
      lines: [compactJson({ events: (SAVE_WAIT.result as { events: unknown[] }).events, timedOut: (SAVE_WAIT.result as { timedOut: boolean }).timedOut })],
      lit: [0, 1],
      trimmed: 'after "Save gift note"; the cursor left out',
    },
    { tool: 'get_state', args: compactJson(callIn(4, 'get_state').args), lines: stateLines(BUG_STATE), lit: [2, 3], trimmed: 'the two functions left out' },
  ],
  steps: [
    { caption: 'status: the cursor that marks now.', calls: 1 },
    { caption: 'After Add fuel cell: one event, the item added.', calls: 2 },
    { caption: 'After Save gift note: nothing.', calls: 3 },
    { caption: 'get_state: the gift note is still empty.', calls: 4, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { lanes, fix, test, enough, which, calls };
