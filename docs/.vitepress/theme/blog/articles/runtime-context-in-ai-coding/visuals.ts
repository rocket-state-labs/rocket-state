import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { COUPON, INFERRED_TOTAL, RESTORED, STATIC, STATIC_INITIAL, WITH_COUPON, WITHOUT_COUPON, shown } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="runtime.kinds" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';
const NOTE = 'Calls made by a script, not by a model.';

const couponNow = shown(WITH_COUPON.cart.coupon);
const percentNow = shown(WITH_COUPON.cart.percentOff);
const totalNow = shown(WITH_COUPON.totalChange.after);
const totalWithout = shown(WITHOUT_COUPON.totalChange.after);

const kinds: MatrixData = {
  kind: 'matrix',
  title: 'Where each kind of context finds the coupon',
  alt: `Four kinds of context asked what the coupon is, with three answering none and the running app answering ${couponNow}.`,
  source: 'Conceptual frame; the values are captured from the code, a fresh run and the running app',
  corner: 'Kind of context',
  columns: ['What is the coupon?', 'Total after the click'],
  rows: [
    { label: 'Prompt context', cells: [{ text: 'whatever was pasted: nothing in this demo' }, { text: 'not stated' }] },
    { label: 'Repository index', cells: [{ text: `\`${shown(STATIC_INITIAL.coupon)}\`, from \`initialState\`` }, { text: 'not stated' }] },
    { label: 'Runtime execution', cells: [{ text: `\`${shown(STATIC_INITIAL.coupon)}\`, a fresh run` }, { text: `${INFERRED_TOTAL} from the code's start; ${totalWithout} in a run with no saved coupon` }] },
    { label: 'Runtime context', cells: [{ text: `\`${couponNow}\`, \`percentOff: ${percentNow}\`` }, { text: totalNow }] },
  ],
  steps: [
    { caption: 'One question, asked of four kinds of context: what is the coupon?', rows: 4, columns: 0 },
    { caption: 'Three sources, one answer: no coupon.', rows: 3, columns: 2 },
    { caption: 'The running app: the coupon the session held.', rows: 4, columns: 2, lit: [3] },
  ],
};

const fortyOr36: DrawingData = {
  kind: 'drawing',
  component: 'FortyOrThirtySix',
  title: `${INFERRED_TOTAL} or ${totalNow}`,
  alt: `Two columns: the code predicts a total of ${INFERRED_TOTAL}, the running app reports ${totalNow} and shows a saved coupon of ${percentNow} percent.`,
  source: `${FROM_CAPTURE}; the left column is the reducer run on its own initial state`,
  markdown: [
    '**Reading the code**',
    '',
    '```text',
    ...STATIC.screen,
    '```',
    '',
    '**Reading the running app**',
    '',
    `- \`${WITH_COUPON.added.action?.type ?? ''}\`: \`Shop.cart.total\` ${shown(WITH_COUPON.totalChange.before)} → ${totalNow}.`,
    `- \`Shop.cart\`: \`coupon: ${couponNow}\`, \`percentOff: ${percentNow}\`.`,
    `- \`${RESTORED.action?.type ?? ''}\` at ${RESTORED.msSinceSessionStart} ms, before the click.`,
  ].join('\n'),
  steps: [
    { caption: 'The code, from its own starting values.' },
    { caption: 'The app, when the user clicked.' },
    { caption: 'The value the code never states.' },
    { caption: 'It was restored before the click.' },
  ],
};

const ladder: DrawingData = {
  kind: 'drawing',
  component: 'EvidenceLadder',
  title: 'Inferred, observed, tested',
  alt: `Three steps of evidence for the cart total, from inferred ${INFERRED_TOTAL}, to observed ${totalNow}, to a test that changes one thing and gets ${totalWithout}, with a fourth step no tool can fill.`,
  source: 'Conceptual frame; the values are captured, from two runs of one script',
  markdown: [
    `1. Inferred: \`total = ${INFERRED_TOTAL}\`.`,
    `2. Observed: the event \`total ${shown(WITH_COUPON.totalChange.before)} → ${totalNow}\`, the snapshot \`percentOff: ${percentNow}\`.`,
    `3. Tested: with the saved coupon the click ends at ${totalNow}; with no saved coupon, at ${totalWithout}.`,
    '4. Decided by the team: should a coupon be restored? No tool decides that.',
  ].join('\n'),
  steps: [
    { caption: 'What you think.' },
    { caption: 'What the app showed.' },
    { caption: 'What happened when one thing changed.' },
    { caption: 'What no tool can decide.' },
  ],
};

const reported: DrawingData = {
  kind: 'drawing',
  component: 'WhatIsReported',
  title: 'What the server sees, and what it does not',
  alt: 'A shop store reporting to the server, an unconnected object staying invisible, and a token replaced by Redacted on its way out.',
  source: FROM_CAPTURE,
  markdown: [
    `- \`status\` lists ${WITH_COUPON.labels.length} label: ${WITH_COUPON.labels.map((label) => `\`${label}\``).join(', ')}.`,
    `- \`find_in_state\` for \`newsletter\`: ${WITH_COUPON.found('newsletter').length === 0 ? '`"matches": []`' : WITH_COUPON.found('newsletter').join(', ')}. The \`visitLog\` object is not connected.`,
    `- \`get_state\` on \`Shop.session\`: \`${compactJson(WITH_COUPON.session)}\`.`,
  ].join('\n'),
  steps: [
    { caption: 'Labelled and connected: reported.' },
    { caption: 'Not connected: invisible.' },
    { caption: 'A key that names a secret never leaves the app.' },
  ],
};

/** A call's result, cut to what the story reads. */
function resultLines(tool: string, args: Record<string, unknown>): string[] {
  const call = COUPON.calls.find((candidate) => candidate.tool === tool && compactJson(candidate.args) === compactJson(args));
  const result = (call?.result ?? {}) as Record<string, unknown>;
  if (tool === 'status') {
    const labels = (result.labels as Array<Record<string, unknown>>).map(({ label }) => ({ label }));
    return [`{ "connected": ${compactJson(result.connected)}, "app": ${compactJson(result.app)}, "labels": ${compactJson(labels)} }`];
  }
  if (tool === 'wait_for_event') {
    return [
      `{ "action": { "type": ${shown(WITH_COUPON.added.action?.type)} },`,
      ...[WITH_COUPON.totalChange].map((change, index, all) => `  ${index === 0 ? '"changes": [' : '             '}${compactJson(change)}${index === all.length - 1 ? '] }' : ','}`),
    ];
  }
  if (tool === 'get_state') {
    const state = result.state as Record<string, unknown>;
    const fields = Object.entries(state).map(([key, value], index, all) => `    ${shown(key)}: ${compactJson(value)}${index === all.length - 1 ? '' : ','}`);
    return ['{ "path": "Shop.cart", "state": {', ...fields, '} }'];
  }
  return [compactJson({ matches: result.matches })];
}

const getStateLines = resultLines('get_state', { path: 'Shop.cart' });
const percentLine = getStateLines.findIndex((line) => line.includes('"percentOff"'));

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The calls',
  alt: `An agent's console: status, a wait for what the click did, the cart read by its path, and a search for the coupon, with percentOff: ${percentNow} lit.`,
  source: FROM_CAPTURE,
  prompt: 'What did the click do to the cart total, and where did the number come from?',
  note: NOTE,
  entries: [
    { tool: 'status', args: '{}', lines: resultLines('status', {}), trimmed: 'the rest of status left out' },
    {
      tool: 'wait_for_event',
      args: '{ "since": "…", "detail": "changes" }',
      lines: resultLines('wait_for_event', {}),
      trimmed: 'the item added, the id, time, payload and cursor left out',
    },
    { tool: 'get_state', args: '{ "path": "Shop.cart" }', lines: getStateLines, lit: [percentLine, percentLine + 1] },
    { tool: 'find_in_state', args: '{ "text": "ORBIT10" }', lines: resultLines('find_in_state', { text: 'ORBIT10' }), trimmed: 'cursor left out' },
  ],
  steps: [
    { caption: 'status: the shop is connected, under one label.', calls: 1 },
    { caption: `wait_for_event: the click, and the total going to ${totalNow}.`, calls: 2 },
    { caption: 'get_state: the cart as it is now.', calls: 3 },
    { caption: `find_in_state: where ${couponNow} lives.`, calls: 4 },
    { caption: `percentOff: ${percentNow}, the value the code never states.`, calls: 4, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { kinds, fortyOr36, ladder, reported, console: agentConsole };
