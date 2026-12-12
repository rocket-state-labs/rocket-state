import { callOf, eventsOf, inWords } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, VisualData } from '../../visuals/types.ts';
import { BY_THE_RULE, EMPTY_EVENT, PROMO_CHANGE, RENAMED, RENAMED_EVENT, screenOf } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="vis.payloads" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const limits: DrawingData = {
  kind: 'drawing',
  component: 'TwoLimits',
  title: 'Two separate limits',
  alt: 'A grid of reasoning against evidence, showing that a sound reasoner with too little evidence is stuck between two causes.',
  source: 'Conceptual: a way to sort failures, not a measurement.',
  markdown: [
    'A grid of reasoning (sound, unsound) against the facts in front of the agent (enough, not enough):',
    '- Sound reasoning, enough facts: fixed.',
    '- Sound reasoning, not enough facts: stuck between two causes.',
    '- Unsound reasoning, enough facts: a wrong conclusion from the right facts.',
    '- Unsound reasoning, not enough facts: both.',
  ].join('\n'),
  steps: [
    { caption: 'Two separate limits: what the agent concludes, and what it can see.' },
    { caption: 'A strong reasoner can still be stuck here.' },
    { caption: 'A better model helps here. More evidence does not.' },
  ],
};

const worlds: DrawingData = {
  kind: 'drawing',
  component: 'TwoWorlds',
  title: 'Two causes, one screen',
  alt: 'Two server answers, an empty list and a list of products, that both lead to the same No products found screen.',
  source: FROM_CAPTURE,
  markdown: `Two runs of the same app. In one the server answers with an empty list; in the other with ${RENAMED_EVENT.action.payload.length} products whose field is spelled \`in_stock\`. Both pass through the same filter, and both screens print: ${screenOf(RENAMED)
    .map((line) => `"${line}"`)
    .join(', ')}.`,
  steps: [
    { caption: 'The server had nothing. The page says so.' },
    { caption: 'The server had products. The filter dropped them all.' },
    { caption: 'The screen cannot tell them apart.' },
  ],
};

const payloads: DrawingData = {
  kind: 'drawing',
  component: 'TwoPayloads',
  title: 'The payload decides',
  alt: 'Two event cards with identical changes, where only the payload shows an empty list in one and products with an in_stock field in the other.',
  source: FROM_CAPTURE,
  markdown: `Two \`products/load/fulfilled\` events, one per run, at ${inWords(EMPTY_EVENT.msSinceSessionStart)} and ${inWords(RENAMED_EVENT.msSinceSessionStart)} ms. Their \`changes\` are the same (\`Shop.products.loading\` true to false). The first payload is \`[]\`; the second holds ${RENAMED_EVENT.action.payload.length} products with an \`in_stock\` field, where the reducer reads \`inStock\`.`,
  steps: [
    { caption: `Same action, ${inWords(EMPTY_EVENT.msSinceSessionStart)} and ${inWords(RENAMED_EVENT.msSinceSessionStart)} ms after each start, same changes.` },
    { caption: 'Only loading moved, in both.' },
    { caption: 'The payloads differ. One name differs by an underscore.' },
  ],
};

const promo: DrawingData = {
  kind: 'drawing',
  component: 'PromoRule',
  title: 'What evidence cannot decide',
  alt: `A state event showing a total of ${PROMO_CHANGE.after} beside two ways to calculate a discount, one giving ${PROMO_CHANGE.after} and one giving ${BY_THE_RULE}.`,
  source: 'The event is captured; the rule is a constructed one, written for this article.',
  markdown: `The event: \`Shop.cart.total\` ${PROMO_CHANGE.before} to ${PROMO_CHANGE.after}. Ten percent first, then 5 off, gives ${PROMO_CHANGE.after}; 5 off first, then ten percent, gives ${BY_THE_RULE}. The rule says 5 off first, so ${BY_THE_RULE} is right, and the event alone could not say so.`,
  steps: [
    { caption: 'The event is exact.' },
    { caption: 'Which order does the rule say?' },
    { caption: 'The rule is not in the event. Someone has to reason from it.' },
  ],
};

/** The renamed run's events as the console shows them: each on a line, the payload a line per product. */
function listLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  const events = eventsOf(RENAMED);
  events.forEach((event, index) => {
    const close = index === events.length - 1 ? ' }' : ' },';
    const action = event.action as { type: string; payload?: unknown[] };
    lines.push(`  { "msSinceSessionStart": ${event.msSinceSessionStart}, "action": { "type": ${compactJson(action.type)},`);
    if (Array.isArray(action.payload)) {
      lines.push('      "payload": [');
      const start = lines.length;
      action.payload.forEach((product, productIndex) => {
        lines.push(`        ${compactJson(product)}${productIndex === action.payload!.length - 1 ? '' : ','}`);
      });
      lit = [start, lines.length];
      lines.push('      ] },');
    } else {
      lines[lines.length - 1] = lines[lines.length - 1].replace(/,$/, ' },');
    }
    lines.push(`    "changes": ${compactJson(event.changes ?? [])}${close}`);
  });
  lines.push('] }');
  return { lines, lit };
}

const listed = listLines();
const status = callOf(RENAMED, 'status').result as { connected: boolean; app: string; labelledPods: string[] };

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The agent asks',
  alt: "An agent's console: the question, a status call and a list_events call, with the fulfilled event's payload of products lit.",
  source: FROM_CAPTURE,
  prompt: 'The list says no products found. Why?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [`{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "labelledPods": ${compactJson(status.labelledPods)} }`],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'list_events',
      args: compactJson(callOf(RENAMED, 'list_events').args),
      lines: listed.lines,
      lit: listed.lit,
      trimmed: "ids, types, the request's meta and the cursor left out",
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the app is connected, and the Shop store reports.', calls: 1 },
    { caption: 'list_events: the request, then its answer, with what each changed.', calls: 2 },
    { caption: 'The payload holds products. The server was not empty.', calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  limits,
  worlds,
  payloads,
  promo,
  console: agentConsole,
};
