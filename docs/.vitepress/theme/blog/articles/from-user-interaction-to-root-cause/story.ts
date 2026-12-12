import capture from './captured/capture.json' with { type: 'json' };
import { callOf, inWords, shown, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "From User Interaction to Root Cause", as its capture tells it: a checkout with a
 * cart, a UI store and a query cache, clicked by a script. The run with the bug (`article`), two
 * repeats of it, the run with the slow quote swapped (`flipped`) and the run with the fix
 * (`fixed`). The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const ARTICLE: CapturedRun = CAPTURE.runs.article;
export const FLIPPED: CapturedRun = CAPTURE.runs.flipped;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;
const REPEATS: CapturedRun[] = [ARTICLE, CAPTURE.runs.repeat2, CAPTURE.runs.repeat3];

/** The store an event came from, and, for the cache, the query's key: `Queries`, `["shipping",1]`. */
export interface Step {
  /** Its place in the run, from 1, as the article numbers it. */
  number: number;
  event: CapturedEvent;
  /** Milliseconds after the first click (the first event). */
  offset: number;
  store: 'Cart' | 'Queries' | 'Ui';
  /** The query's key, for an event of the cache: `["shipping",1]`. */
  queryKey?: string;
  action: string;
  /** What it changed, in a few words. */
  summary: string;
  /** After it: the items in the cart, the count the shown shipping is for, and the rule. */
  itemsInCart: number;
  shippingFor: number | null;
  ruleHolds: boolean;
}

/** The events a run's `wait_for_event` call returned. */
export function waitedEvents(run: CapturedRun): CapturedEvent[] {
  return (callOf(run, 'wait_for_event').result as { events: CapturedEvent[] }).events;
}

/** A change's path without the cache's long label: `["Queries [\"shipping\",1]"].state` is `state`. */
function shortPath(path: string): string {
  return path.replace(/^\["Queries \[[^\]]*\]"\]\.?/, '');
}

/** What an event changed, as the article's table says it. */
function summaryOf(action: string, changes: CapturedChange[]): string {
  if (action === 'added' && changes.length === 1 && !('before' in changes[0])) return 'the cache creates the entry';
  if (action === 'fetch' || action === 'success') {
    const watched = action === 'fetch' ? 'state' : 'data';
    const change = changes.find((candidate) => shortPath(candidate.path) === watched);
    if (change === undefined) return '';
    if (!('before' in change)) return `\`${watched}\` is \`${shown(change.after)}\``;
    return `\`${watched}\` \`${shown(change.before)}\` to \`${shown(change.after)}\``;
  }
  return changes
    .map((change) => {
      if (!('before' in change)) return `\`${change.path}\` is \`${shown(change.after)}\``;
      return `\`${change.path}\` ${shown(change.before)} to ${shown(change.after)}`;
    })
    .join(', ');
}

/** A run's events, numbered, with the rule checked after each (as `divergence.mjs` does). */
export function stepsOf(run: CapturedRun): Step[] {
  const events = waitedEvents(run);
  const first = events[0].msSinceSessionStart;
  let itemsInCart = 0;
  let shippingFor: number | null = null;
  return events.map((event, index) => {
    const changes = event.changes ?? [];
    for (const change of changes) {
      const item = /^Cart\.items\[(\d+)\]$/.exec(change.path);
      if (item) itemsInCart = Number(item[1]) + 1;
      if (change.path === 'Ui.shipping') shippingFor = (change.after as { count?: number } | null)?.count ?? null;
      if (change.path === 'Ui.shipping.count') shippingFor = change.after as number;
    }
    const label = event.type.replace(/^[^/]+\//, '');
    const queryKey = /^Queries (.+)$/.exec(label)?.[1];
    const action = event.action?.type ?? event.type;
    return {
      number: index + 1,
      event,
      offset: event.msSinceSessionStart - first,
      store: queryKey === undefined ? (label as 'Cart' | 'Ui') : 'Queries',
      queryKey,
      action,
      summary: summaryOf(action, changes),
      itemsInCart,
      shippingFor,
      ruleHolds: shippingFor === null || shippingFor === itemsInCart,
    };
  });
}

/** The page's lines as the screen printed them: the milliseconds after the first click, and the line. */
export function screenOf(run: CapturedRun): Array<{ ms: number; items: number; shipping: string; total: string }> {
  return run.screen.map((line) => {
    const parts = /^(\d+) ms screen: (\d+) item\(s\), shipping (\S+), total (\S+)$/.exec(line);
    if (parts === null) throw new Error(`A screen line the story cannot read: ${line}`);
    return { ms: Number(parts[1]), items: Number(parts[2]), shipping: parts[3], total: parts[4] };
  });
}

export const STEPS = stepsOf(ARTICLE);
export const FLIPPED_STEPS = stepsOf(FLIPPED);
export const FIXED_STEPS = stepsOf(FIXED);

/** The first event after which the rule fails, in a run; undefined when it always held. */
export function firstBreak(steps: Step[]): Step | undefined {
  return steps.find((step) => !step.ruleHolds);
}

const BAD_WRITE = firstBreak(STEPS) as Step;
/** The UI store's event just before the bad write: the customer pressing "Review order". */
const UI_BEFORE = STEPS.filter((step) => step.store === 'Ui' && step.number < BAD_WRITE.number);
const NEAREST = UI_BEFORE[UI_BEFORE.length - 1];
/** The answer the bad write copied: the success of the query for one item. */
const OLD_ANSWER = STEPS.find((step) => step.action === 'success' && step.queryKey === '["shipping",1]') as Step;
const OLD_FETCH = STEPS.find((step) => step.action === 'fetch' && step.queryKey === '["shipping",1]') as Step;
export { BAD_WRITE, NEAREST, OLD_ANSWER, OLD_FETCH };

/** Across the three runs of the same app: how far apart the same event landed, at most. */
function repeatSpread(): number {
  const runs = REPEATS.map(stepsOf);
  return Math.max(...runs[0].map((_, index) => Math.max(...runs.map((steps) => steps[index].offset)) - Math.min(...runs.map((steps) => steps[index].offset))));
}

/** A list as a sentence says it: `906, 903 and 904`. */
function sentenceList(values: string[]): string {
  return `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
}

const SCREEN = screenOf(ARTICLE);
const FLIPPED_SCREEN = screenOf(FLIPPED);
const FIXED_SCREEN = screenOf(FIXED);
const FLIPPED_BREAK = firstBreak(FLIPPED_STEPS) as Step;
const FLIPPED_HEAL = FLIPPED_STEPS.slice(FLIPPED_BREAK.number).find((step) => step.ruleHolds) as Step;
/** The line where the flipped run first shows the wrong shipping, and where it is put right. */
const FLIPPED_WRONG = FLIPPED_SCREEN.find((line) => line.shipping !== '-') as (typeof FLIPPED_SCREEN)[number];
const FLIPPED_RIGHT = FLIPPED_SCREEN[FLIPPED_SCREEN.length - 1];
const lastOf = <T>(list: T[]): T => list[list.length - 1];

/** The values `get_state` returned at the end of the run with the bug. */
const STATE = callOf(ARTICLE, 'get_state').result as { values: Record<string, unknown> };
const SHOWN_SHIPPING = (STATE.values.Ui as { shipping: { count: number; cost: number } }).shipping;
const ITEMS = STATE.values['Cart.items'] as string[];
export { FLIPPED_BREAK, FLIPPED_HEAL, ITEMS, SCREEN, FIXED_SCREEN, FLIPPED_SCREEN, SHOWN_SHIPPING, STATE };

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="root.badWriteMs" />`). */
export const FACTS: Record<string, string> = {
  eventCount: inWords(STEPS.length),
  heldFor: inWords(BAD_WRITE.number - 1),
  badWriteNumber: inWords(BAD_WRITE.number),
  badWriteMs: inWords(BAD_WRITE.offset),
  badWriteAction: BAD_WRITE.action,
  repeatSpread: inWords(repeatSpread()),
  repeatLast: sentenceList(REPEATS.map((run) => inWords(lastOf(stepsOf(run)).offset))),
  nearestGap: inWords(BAD_WRITE.offset - NEAREST.offset),
  oldAnswerNumber: inWords(OLD_ANSWER.number),
  oldAnswer: shown(SHOWN_SHIPPING),
  subtotal: lastOf(SCREEN.filter((line) => line.shipping === '-')).total,
  rightShipping: lastOf(FIXED_SCREEN).shipping,
  wrongShipping: lastOf(SCREEN).shipping,
  rightTotal: lastOf(FIXED_SCREEN).total,
  wrongTotal: lastOf(SCREEN).total,
  flippedTotal: FLIPPED_RIGHT.total,
  flippedWrongMs: inWords(FLIPPED_WRONG.ms),
  flippedRightMs: inWords(FLIPPED_RIGHT.ms),
  flippedBreak: inWords(FLIPPED_BREAK.number),
  flippedHeal: inWords(FLIPPED_HEAL.number),
  testActual: inWords(SHOWN_SHIPPING.count),
  testExpected: inWords(ITEMS.length),
  fixedLastScreen: lastOf(FIXED.screen),
  fixedShipping: shown((callOf(FIXED, 'get_state').result as { values: { Ui: { shipping: unknown } } }).values.Ui.shipping),
  zustand: CAPTURE.capturedWith.libraries.zustand,
  query: CAPTURE.capturedWith.libraries['@tanstack/query-core'],
  node: CAPTURE.capturedWith.node,
  release: releaseLabel(CAPTURE.capturedWith.release),
};
