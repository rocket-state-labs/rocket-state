import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, MatrixData, VisualData } from '../../visuals/types.ts';
import { OK_RUN, RENDERS, resultsOf, SCREEN_AFTER, SECOND_ADD, type SliceEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="arch.click" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const owners: VisualData = {
  kind: 'drawing',
  component: 'FeatureFolders',
  title: 'Who may read and who may write',
  alt: "Feature folders where only each feature's own module writes its state, and a checkout module reads from cart and catalog.",
  source: "Drawn from the slice's files in this article's recipe",
  markdown: [
    'Four feature folders, `catalog/`, `cart/`, `checkout/` and `session/`, and `screens/Shop`, which wires them and holds no state.',
    'Inside `cart/`, the writable pod is private and everyone else gets a read-only view; a click reaches the cart only through `addToCart()`.',
    'The checkout reads the cart and the catalog, which never import each other.',
  ].join(' '),
  steps: [
    { caption: 'One folder per feature.' },
    { caption: 'One module writes. Everyone may read.' },
    { caption: 'The only way in is an action.' },
    { caption: 'A value from two features lives in a third module.' },
  ],
};

const click: VisualData = {
  kind: 'drawing',
  component: 'ClickChain',
  title: 'One click, in order',
  alt: `A ${SECOND_ADD.length}-step chain from a cart write to two recalculated values and two updated parts of the screen, ${SCREEN_AFTER.badge} and ${SCREEN_AFTER.total}.`,
  source: FROM_CAPTURE,
  markdown: SECOND_ADD.map((event) => `- \`${event.type}\`${event.triggeredBy === undefined ? '' : `, triggered by ${event.triggeredBy.join(', ')}`}`).join('\n'),
  steps: [
    { caption: 'The write names itself: which function, and what changed.' },
    { caption: 'Two derived values recalculate, each saying what woke it.' },
    { caption: 'Two small pieces of the screen render, and nothing else.' },
  ],
};

const kinds: VisualData = {
  kind: 'drawing',
  component: 'TwoKinds',
  title: 'Server state and app state',
  alt: 'Two lanes, the catalog the server owns and the cart only the app knows, with a total that reads from both.',
  source: FROM_CAPTURE,
  markdown:
    'The catalog (server state) reports `loading`, then `success`, under its own label; the cart (app state) reports its first write; the cart total reads both and stores neither.',
  steps: [
    { caption: 'The server owns the products: the catalog loads, and the total is still nothing.' },
    { caption: 'The app owns the cart: one click, and the total follows.' },
    { caption: 'The total reads both and stores neither.' },
  ],
};

const PIECES = [
  ['ProductList', 'Product list'],
  ['CartBadge', 'Cart badge'],
  ['CartPanel', 'Cart panel'],
  ['CartTotal', 'Cart total'],
] as const;

const renders: MatrixData = {
  kind: 'matrix',
  title: 'What rendered',
  alt: 'Render counts per step: adding to the cart renders the badge, the cart panel and the total once each, never the product list, and signing in renders none of them.',
  source: 'Commits counted with React Profiler in jsdom; counts, not timings',
  corner: 'Step',
  columns: PIECES.map(([, name]) => name),
  rows: RENDERS.map((row) => ({ label: row.step, cells: PIECES.map(([key]) => ({ text: String(row[key]) })) })),
  steps: [
    { caption: 'A new line, then a quantity: the badge, the panel and the total render once each.', rows: 2, columns: 4 },
    { caption: 'The same for the antenna. The product list never renders.', rows: 4, columns: 4 },
    { caption: 'Signing in is another feature: none of the four renders.', rows: RENDERS.length, columns: 4, lit: [RENDERS.length - 1] },
  ],
};

/** An event on one line: its type, then what woke it or who wrote it, then what changed. */
function eventLine(event: SliceEvent): string {
  const cause = event.origin === undefined ? `"triggeredBy": ${compactJson(event.triggeredBy ?? [])}` : `"origin": ${compactJson(event.origin)}`;
  const changes = (event.changes ?? []).map((change) => `${change.path} ${String(change.before)} → ${String(change.after)}`);
  return `${event.type}  ${cause}${changes.length === 0 ? '' : `  ${changes.join(', ')}`}`;
}

/** The status the agent asked for right before the second click. */
const status = resultsOf<{ connected: boolean; app: string; labels: Array<{ label: string; source: string }> }>(OK_RUN, 'status')[2];
const waitLines = SECOND_ADD.map(eventLine);

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The agent asks',
  alt: "An agent's console: the question, status, and a wait that returns the cart write and the four reactions it woke, the write lit.",
  source: FROM_CAPTURE,
  prompt: 'We clicked Add twice on the fuel cell. What did the second click do?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${status.connected}, "app": ${compactJson(status.app)},`,
        `  "labels": ${compactJson(status.labels.map(({ label }) => label))} }`,
      ],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '<cursor>', detail: 'changes', settleMs: 150 }),
      lines: waitLines,
      lit: [0, 1],
      trimmed: 'one line per event: its type, its cause, what it changed; ids and times left out',
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status, right before the click: the slice is connected, and the cart has reported.', calls: 1 },
    { caption: 'The wait returns the write, then everything it woke, in order.', calls: 2 },
    { caption: 'The first event names the function that wrote and what it changed.', calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { owners, click, kinds, renders, console: agentConsole };
