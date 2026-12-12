import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT } from '../../../../../../src/mcp/wire';
import type { DrawingData, FlowData, VisualData } from '../../visuals/types.ts';
import {
  BUGGY,
  changeLine,
  COUNTED,
  FIXED,
  screenOf,
  stateAfter,
  TWO_KINDS,
  waitedEvents,
  type CountedWrite,
  type WaitedEvent,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="why.chain" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository. Calls made by a script, not by a model.';

// ------------------------------------------------------------- the same click, two views

/** The data of `ClickTwoViews.vue`: the screen before and after the click, and the event the click left. */
export interface TwoViewsData extends DrawingData {
  before: string;
  after: string;
  event: WaitedEvent;
}

const [ADDED, TOTALLED, RULED] = waitedEvents(BUGGY);
const addedChange = changeLine(ADDED.changes?.[0] ?? { path: '' });

const twoViews: TwoViewsData = {
  kind: 'drawing',
  component: 'ClickTwoViews',
  title: 'The same click, two views',
  alt: `Two panels: the screen shows ${screenOf(BUGGY, 2)}, and the state event shows the add button wrote the second item.`,
  source: FROM_CAPTURE,
  markdown: [
    `- **What the screen shows**, before the click: \`${screenOf(BUGGY, 1)}\`; after it: \`${screenOf(BUGGY, 2)}\`.`,
    `- **What the state reports**: \`${ADDED.type}\`, origin \`${ADDED.origin ?? ''}\`, \`${addedChange}\`.`,
  ].join('\n'),
  before: screenOf(BUGGY, 1),
  after: screenOf(BUGGY, 2),
  event: ADDED,
  steps: [
    { caption: `Before the click, the screen reads ${screenOf(BUGGY, 1)}.` },
    { caption: 'Our script clicks Add antenna.' },
    { caption: 'The screen changes in one place: the total. Shipping stays the same.' },
    { caption: `The state shows who made the write: ${ADDED.origin ?? ''}, and what it changed: ${ADDED.changes?.[0]?.path ?? ''}.` },
    { caption: 'The click reached the state. Whether $5.00 is right, the screen cannot say.' },
  ],
};

// ------------------------------------------------------------- the chain of events

/** The data of `EventChain.vue`: one run's events after the click, and what the screen and the state said. */
export interface ChainData extends DrawingData {
  events: WaitedEvent[];
  /** The card drawn where no event came: the write of the fee the bug left out. */
  missing?: string;
  screen: string;
  state: string;
}

function stateLine(run: typeof BUGGY): string {
  const values = stateAfter(run);
  return `get_state: Total ${values.Total}, Shipping.fee ${values.Shipping.fee}`;
}

const chainMarkdown = (events: WaitedEvent[]) =>
  events
    .map((event) => {
      const parts = [`\`${event.type}\``];
      if (event.origin !== undefined) parts.push(`origin \`${event.origin}\``);
      if (event.triggeredBy !== undefined) parts.push(`triggeredBy \`${event.triggeredBy.join(', ')}\``);
      for (const change of event.changes ?? []) parts.push(`\`${changeLine(change)}\``);
      return `1. ${parts.join(', ')}`;
    })
    .join('\n');

const chain: ChainData = {
  kind: 'drawing',
  component: 'EventChain',
  title: 'Three events, and the one that did not come',
  alt: 'A chain of three events from one click ending at a satellite, with a dashed empty slot where a shipping change did not occur.',
  source: FROM_CAPTURE,
  markdown: `${chainMarkdown(waitedEvents(BUGGY))}\n\nNo \`pod/Shipping\` event follows. ${stateLine(BUGGY)}.`,
  events: waitedEvents(BUGGY),
  missing: 'pod/Shipping',
  screen: screenOf(BUGGY, 2),
  state: stateLine(BUGGY),
  steps: [
    { caption: `The click: ${ADDED.type}, named ${ADDED.origin ?? ''}, adds the antenna.` },
    { caption: `${TOTALLED.type.replace('computedPod/', '')} read ${TOTALLED.triggeredBy?.join(', ') ?? ''}, so it was worked out again: ${changeLine(TOTALLED.changes?.[0] ?? { path: '' }).replace('Total ', '')}.` },
    { caption: `The satellite ${RULED.type.replace('satellite/', '')} read Total, so it ran.` },
    { caption: 'Then nothing: no pod/Shipping event. The rule ran and kept $5.' },
    { caption: 'Look here: the code that reacts to Total.' },
  ],
};

const fixedEvents = waitedEvents(FIXED);
const feeWrite = fixedEvents[fixedEvents.length - 1];

const afterFix: ChainData = {
  kind: 'drawing',
  component: 'EventChain',
  title: 'The same two calls after the fix',
  alt: 'The same chain with a fourth event in which the shipping satellite sets the fee to zero, and a screen showing free shipping.',
  source: FROM_CAPTURE,
  markdown: `${chainMarkdown(fixedEvents)}\n\nThe screen: \`${screenOf(FIXED, 2)}\`.`,
  events: fixedEvents,
  screen: screenOf(FIXED, 2),
  state: stateLine(FIXED),
  steps: [
    { caption: 'The same three events, in the same order.' },
    { caption: `A fourth: the satellite wrote ${changeLine(feeWrite.changes?.[0] ?? { path: '' })}.` },
    { caption: `The screen now reads ${screenOf(FIXED, 2)}.` },
    { caption: `Nobody passed an origin: the write names the satellite, ${feeWrite.origin ?? ''}.` },
  ],
};

// ------------------------------------------------------------- who is rendered

/** The data of `RenderTree.vue`: the counts after each write, from the capture. */
export interface RenderTreeData extends DrawingData {
  rows: CountedWrite[];
}

const last = COUNTED[COUNTED.length - 1];

const renderTree: RenderTreeData = {
  kind: 'drawing',
  component: 'RenderTree',
  title: 'Who is rendered by which write',
  alt: 'A component tree where adding an item renders the badge and the total, and setting a coupon renders only the coupon field.',
  source: 'Counted with React’s <Profiler> in jsdom, from the capture. Counts, not timings.',
  markdown: COUNTED.map(
    (row) =>
      `- ${row.write}: CartBadge ${row.counts.CartBadge}, TotalLabel ${row.counts.TotalLabel}, CouponField ${row.counts.CouponField}, Shop ${row.counts.Shop}`,
  ).join('\n'),
  rows: COUNTED,
  steps: [
    { caption: 'After mount, each component has rendered once. No updates yet.' },
    { caption: `${COUNTED[1].write}: Cart.items and Total change, so the badge and the total render.` },
    { caption: `${COUNTED[2].write}: the same two, and nothing else.` },
    { caption: `${COUNTED[3].write}: only Cart.coupon changes, so only the coupon field renders.` },
    { caption: `Shop rendered ${last.counts.Shop === 1 ? 'once' : `${last.counts.Shop} times`}. Counts from one example in jsdom, not a timing.` },
  ],
};

// ------------------------------------------------------------- one session, two kinds

const [storeEvent, podEvent] = waitedEvents(TWO_KINDS);

const twoKinds: FlowData = {
  kind: 'flow',
  title: 'One session, two kinds of state',
  alt: 'An app with a Zustand store and a pod reporting through one local server; the agent reads the store’s event with an action and the pod’s event with an origin.',
  source: FROM_CAPTURE,
  columns: ['Your app', 'On your machine', 'Your agent'],
  parties: [
    { id: 'store', label: 'Cart', detail: 'Zustand, with its adapter', column: 0, row: 0 },
    { id: 'pod', label: 'Shipping', detail: 'a pod', column: 0, row: 1, isOurs: true },
    { id: 'server', label: 'rocket-state mcp', detail: `${DEFAULT_MCP_HOST}:${DEFAULT_MCP_PORT}`, column: 1, row: 0, isOurs: true },
    { id: 'agent', label: 'The agent', detail: 'reads one list', column: 2, row: 0 },
  ],
  links: [
    { from: 'store', to: 'server', label: `${storeEvent.type}, ${storeEvent.action?.type ?? ''}` },
    { from: 'pod', to: 'server', label: `${podEvent.type}, origin ${podEvent.origin ?? ''}` },
    { from: 'agent', to: 'server', label: 'status, wait_for_event' },
  ],
  steps: [
    { caption: `One click writes both. The Zustand store reports ${storeEvent.type}, with its action ${storeEvent.action?.type ?? ''}.`, links: 1 },
    { caption: `The pod reports ${podEvent.type} to the same session, with its origin ${podEvent.origin ?? ''}.`, links: 2 },
    { caption: 'The agent reads both in one list, in the order they changed.', links: 3 },
    { caption: 'An adapter reports the state and the action. A pod also reports its origin.', links: 3 },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  twoViews,
  chain,
  afterFix,
  renderTree,
  twoKinds,
};
