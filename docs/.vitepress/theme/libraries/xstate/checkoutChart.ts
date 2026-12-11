/**
 * The drawing of the stage's checkout machine (`checkoutMachine.ts`): its states, the event
 * types each one handles as the adapter reports them (`Checkout.handles`), the transitions
 * between them, and where each sits in a wide drawing and in a narrow one.
 *
 * It is data, not the machine: the page draws it without loading XState.
 * `tests/docs.xstateStage.test.ts` runs the real machine with the real adapter and holds every
 * line of it to what the agent reads. Change the machine, and that test says what to draw.
 */

export type ChartStateId = 'cart' | 'payment' | 'declined' | 'paid';

export interface ChartState {
  id: ChartStateId;
  /** The event types its transitions take, as the adapter lists them in `handles`. */
  handles: readonly string[];
  /** Events it handles without leaving: drawn inside it, with what they run. */
  inner: ReadonlyArray<{ event: string; runs: string }>;
  tag?: string;
  /** The id of the actor it invokes while it is active. */
  invokes?: string;
  isFinal?: boolean;
}

export interface ChartEdge {
  from: ChartStateId;
  to: ChartStateId;
  /** The event's type as the agent reads it: the action of the event that takes it. */
  eventType: string;
  /** What the drawing writes on it, as the machine's configuration names it. */
  label: string;
  guard?: string;
}

export const INITIAL_STATE: ChartStateId = 'cart';

export const CHART_STATES: readonly ChartState[] = [
  {
    id: 'cart',
    handles: ['ADD', 'CLEAR', 'CHECKOUT'],
    inner: [
      { event: 'ADD', runs: 'assign' },
      { event: 'CLEAR', runs: 'assign' },
    ],
  },
  {
    id: 'payment',
    handles: ['CANCEL', 'xstate.done.actor.charge', 'xstate.error.actor.charge'],
    inner: [],
    tag: 'busy',
    invokes: 'charge',
  },
  { id: 'declined', handles: ['xstate.after.3000.checkout.declined'], inner: [] },
  { id: 'paid', handles: [], inner: [], isFinal: true },
];

export const CHART_EDGES: readonly ChartEdge[] = [
  { from: 'cart', to: 'payment', eventType: 'CHECKOUT', label: 'CHECKOUT', guard: 'hasItems' },
  { from: 'payment', to: 'cart', eventType: 'CANCEL', label: 'CANCEL' },
  { from: 'payment', to: 'paid', eventType: 'xstate.done.actor.charge', label: 'onDone' },
  { from: 'payment', to: 'declined', eventType: 'xstate.error.actor.charge', label: 'onError' },
  { from: 'declined', to: 'cart', eventType: 'xstate.after.3000.checkout.declined', label: 'after 3000' },
];

export function edgeKey(from: string, to: string): string {
  return `${from}>${to}`;
}

export function chartStateOf(id: string): ChartState | undefined {
  return CHART_STATES.find((state) => state.id === id);
}

/** Where a box sits. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where an edge runs (`d`, drawn from its start to its arrow), and where its words sit. */
export interface EdgePlace {
  d: string;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
}

export interface ChartLayout {
  width: number;
  height: number;
  boxes: Record<ChartStateId, Box>;
  edges: Record<string, EdgePlace>;
  /** The initial state's dot, and the line from it. */
  initial: { x: number; y: number; d: string };
}

/** Side by side, for a page as wide as a doc page's column. */
export const WIDE_LAYOUT: ChartLayout = {
  width: 600,
  height: 252,
  boxes: {
    cart: { x: 28, y: 40, width: 148, height: 118 },
    payment: { x: 262, y: 40, width: 140, height: 104 },
    paid: { x: 474, y: 40, width: 118, height: 72 },
    declined: { x: 262, y: 194, width: 140, height: 50 },
  },
  edges: {
    [edgeKey('cart', 'payment')]: { d: 'M176 70 H262', labelX: 219, labelY: 63, anchor: 'middle' },
    [edgeKey('payment', 'cart')]: { d: 'M262 118 H176', labelX: 219, labelY: 134, anchor: 'middle' },
    [edgeKey('payment', 'paid')]: { d: 'M402 76 H474', labelX: 438, labelY: 69, anchor: 'middle' },
    [edgeKey('payment', 'declined')]: { d: 'M332 144 V194', labelX: 340, labelY: 173, anchor: 'start' },
    [edgeKey('declined', 'cart')]: {
      d: 'M262 219 H112 Q102 219 102 209 V158',
      labelX: 186,
      labelY: 236,
      anchor: 'middle',
    },
  },
  initial: { x: 10, y: 70, d: 'M14 70 H28' },
};

/** One above the other, for a phone. */
export const NARROW_LAYOUT: ChartLayout = {
  width: 320,
  height: 430,
  boxes: {
    cart: { x: 24, y: 14, width: 176, height: 112 },
    payment: { x: 24, y: 196, width: 176, height: 104 },
    paid: { x: 24, y: 354, width: 176, height: 68 },
    declined: { x: 224, y: 286, width: 90, height: 50 },
  },
  edges: {
    [edgeKey('cart', 'payment')]: { d: 'M64 126 V196', labelX: 72, labelY: 155, anchor: 'start' },
    [edgeKey('payment', 'cart')]: { d: 'M168 196 V126', labelX: 176, labelY: 165, anchor: 'start' },
    [edgeKey('payment', 'paid')]: { d: 'M112 300 V354', labelX: 120, labelY: 331, anchor: 'start' },
    [edgeKey('payment', 'declined')]: {
      d: 'M200 262 H259 Q269 262 269 272 V286',
      labelX: 232,
      labelY: 255,
      anchor: 'middle',
    },
    [edgeKey('declined', 'cart')]: {
      d: 'M296 286 V80 Q296 70 286 70 H200',
      labelX: 290,
      labelY: 112,
      anchor: 'end',
    },
  },
  initial: { x: 112, y: 4, d: 'M112 4 V14' },
};
