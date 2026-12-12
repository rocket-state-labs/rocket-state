import type { CapturedChange } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, TimelineData, VisualData } from '../../visuals/types.ts';
import { ADD, CHECKOUT, GET_ARGS, MACHINE, MISSPELLED, PAYMENT, STATUS, STORE, STORE_MISSPELLED, STORE_REFUSED, WAIT_ARGS, type MachineEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="xstateDebug.timeline" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

/** A change as a short line, the label left out: `total 0 → 40`, `value "cart" → "pending"`. */
function changeLine(change: CapturedChange): string {
  const path = change.path.replace(/^Checkout\.(context\.)?/, '');
  if (!('before' in change)) return `+ ${path} ${JSON.stringify(change.after)}`;
  if (!('after' in change)) return `- ${path} ${JSON.stringify(change.before)}`;
  return `${path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
}

/** The changes a step shows: the value and the total, the lines a reader needs. */
const mainChanges = (event: MachineEvent) => (event.changes ?? []).filter((change) => !change.path.includes('handles')).map(changeLine);

const AXIS_END = Math.ceil((MISSPELLED.msSinceSessionStart + 1) / 200) * 200;
/** The axis starts a little before the first event: the session's first 400 ms hold nothing. */
const AXIS_START = Math.floor((ADD.msSinceSessionStart - 150) / 100) * 100;

const timeline: TimelineData = {
  kind: 'timeline',
  title: 'The machine, event by event',
  alt: `A timeline of the machine's events: ADD and CHECKOUT at ${ADD.msSinceSessionStart} ms move it to pending, then two payment events at ${PAYMENT.msSinceSessionStart} and ${MISSPELLED.msSinceSessionStart} ms that change nothing, the state still ${MACHINE.value}.`,
  source: FROM_CAPTURE,
  unit: 'ms',
  from: AXIS_START,
  to: AXIS_END,
  runs: [
    {
      events: [
        // ADD and CHECKOUT were processed in the same millisecond: one mark for both
        { at: CHECKOUT.msSinceSessionStart, label: `${ADD.action?.type}, ${CHECKOUT.action?.type}`, changes: [...mainChanges(ADD), ...mainChanges(CHECKOUT)], badge: String((CHECKOUT.changes ?? []).find((change) => change.path === 'Checkout.value')?.after ?? '') },
        { at: PAYMENT.msSinceSessionStart, label: PAYMENT.action?.type ?? '', changes: mainChanges(PAYMENT), badge: MACHINE.value, isCulprit: true },
        { at: MISSPELLED.msSinceSessionStart, label: MISSPELLED.action?.type ?? '', changes: mainChanges(MISSPELLED), badge: MACHINE.value, isCulprit: true },
      ],
    },
  ],
  steps: [
    { caption: 'The shopper adds a fuel cell and checks out: the machine moves to pending.', reached: [1] },
    { caption: "The provider's answer arrives. It is processed, and changes nothing.", reached: [2] },
    { caption: 'A misspelled type: processed too, and it changes nothing either.', reached: [3] },
  ],
};

const tree: DrawingData = {
  kind: 'drawing',
  component: 'HandlesTree',
  title: 'Refused, or not handled?',
  alt: 'A decision tree that tells a likely guard refusal from an event no state handles, using whether the event type is listed in handles.',
  source: 'The tree is a reading; the two events and handles are captured from the MCP server built from this repository',
  markdown: `The machine did not move. Is there an event? If not, it never reached the actor. If there is, is its type in \`handles\` (${MACHINE.handles.map((type) => `\`${type}\``).join(', ')})? \`${PAYMENT.action?.type}\` is: most often a guard refused it. \`${MISSPELLED.action?.type}\` is not: no state handles it.`,
  steps: [
    { caption: 'The machine did not move. Two questions tell the causes apart.' },
    { caption: `${PAYMENT.action?.type} is an event, and its type is in handles: most often a guard refused it.` },
    { caption: `${MISSPELLED.action?.type} is an event, and its type is not in handles: no state handles it.` },
  ],
};

const guard: DrawingData = {
  kind: 'drawing',
  component: 'GuardInputs',
  title: "The guard's two inputs",
  alt: `A payment of ${PAYMENT.action?.amountPaid} and an order total of ${MACHINE.context.total} beside a guard that compares them for equality.`,
  source: "The values: captured from the MCP server built from this repository. The guard: the machine's file",
  markdown: `The event carried \`amountPaid: ${PAYMENT.action?.amountPaid}\`; the context held \`total: ${MACHINE.context.total}\`. The guard reads \`event.amountPaid === context.total\`. The adapter does not report the guard's result: compare the inputs.`,
  steps: [
    { caption: "The event's payload: what the provider sent." },
    { caption: 'The context: what the machine held.' },
    { caption: "Compare the inputs. The adapter does not report the guard's result." },
  ],
};

const matrix: MatrixData = {
  kind: 'matrix',
  title: 'A machine against a store',
  alt: 'A table comparing what you read from an XState machine and from an XState Store store.',
  source: FROM_CAPTURE,
  corner: 'What you read',
  columns: ['XState 5 machine', 'XState Store store'],
  rows: [
    { label: 'Event type in the session', cells: [{ text: `\`${PAYMENT.type}\`` }, { text: `\`${STORE_REFUSED.type}\`` }] },
    {
      label: 'What `get_state` shows',
      cells: [{ text: `\`${Object.keys(MACHINE).join('`, `')}\`` }, { text: `\`${Object.keys(STORE).join('`, `')}\`; the order's status in the context` }],
    },
    { label: 'Refused payment', cells: [{ text: 'an event, no `changes`, type in `handles`' }, { text: `\`${STORE_REFUSED.action?.type}\`, no \`changes\`` }] },
    { label: 'Misspelled event', cells: [{ text: 'an event, no `changes`, type not in `handles`' }, { text: `\`${STORE_MISSPELLED.action?.type}\`, no \`changes\`` }] },
  ],
  steps: [
    { caption: 'The machine: the misspelled event and the refused one differ by handles.', rows: 4, columns: 1 },
    { caption: 'The store: no states, so no handles to compare against.', rows: 4, columns: 2 },
    { caption: "In the store, a refused event and a misspelled one look alike. Read the store's code.", rows: 4, columns: 2, lit: [2, 3] },
  ],
};

/** The machine's events as the console shows them: type and action, then whether anything changed. */
function eventLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  MACHINE_LINES.forEach((event, index) => {
    const start = lines.length;
    const end = index === MACHINE_LINES.length - 1 ? ' }' : ' },';
    const changed = (event.changes ?? []).length;
    const { type, ...payload } = event.action ?? { type: '' };
    const hasPayload = Object.keys(payload).length > 0;
    lines.push(`  { "action": { "type": ${JSON.stringify(type)}${hasPayload ? ',' : ' },'}`);
    if (hasPayload) lines.push(`      ${compactJson(payload).slice(2, -2)} },`);
    lines.push(`    ${changed === 0 ? 'no "changes"' : `"changes": ${changed} paths`}${end}`);
    if (event === PAYMENT) lit = [start, lines.length];
  });
  lines.push('] }');
  return { lines, lit };
}

const MACHINE_LINES: MachineEvent[] = [ADD, CHECKOUT, PAYMENT, MISSPELLED];
const listed = eventLines();
const handlesLine = `  "handles": ${compactJson(MACHINE.handles)},`;

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The tool calls',
  alt: 'A console with a status call, a wait_for_event call whose PAYMENT_SUCCEEDED event has no changes, and a get_state call whose handles list includes PAYMENT_SUCCEEDED.',
  source: FROM_CAPTURE,
  prompt: 'The payment succeeded and the checkout is still pending. What did the machine do?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        '{ "labels": [',
        ...STATUS.labels.map(({ label, source }, index) => `    ${compactJson({ label, source })}${index === STATUS.labels.length - 1 ? ' ] }' : ','}`),
      ],
      trimmed: 'the rest of status left out',
    },
    { tool: 'wait_for_event', args: compactJson({ ...WAIT_ARGS, since: '…' }), lines: listed.lines, lit: listed.lit, trimmed: "the machine's events only; the store's left out" },
    {
      tool: 'get_state',
      args: compactJson(GET_ARGS),
      lines: [`{ "value": ${compactJson(MACHINE.value)}, "status": ${compactJson(MACHINE.status)},`, handlesLine, `  "context": ${compactJson(MACHINE.context)} }`],
      lit: [1, 2],
      trimmed: 'the store left out',
    },
  ],
  steps: [
    { caption: 'The question, from the screen.', calls: 0 },
    { caption: 'status: the machine and the store report, each under its label.', calls: 1 },
    { caption: "wait_for_event: the machine's events since the cursor.", calls: 2 },
    { caption: 'get_state: the machine is still pending, and handles lists the payment.', calls: 3 },
    { caption: 'The payment was processed, changed nothing, and its type is handled.', calls: 3, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  timeline,
  tree,
  guard,
  matrix,
  console: agentConsole,
};
