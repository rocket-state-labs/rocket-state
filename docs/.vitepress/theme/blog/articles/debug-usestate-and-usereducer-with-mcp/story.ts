import capture from './captured/capture.json' with { type: 'json' };
import { callOf, shown, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Debug React useState and useReducer With MCP", as its capture tells it:
 * four steps of a shopper (add a fuel cell, type ORBIT10, add an antenna, click Apply) on the
 * checkout with the bug (`bug`), with the fix (`fixed`), with the fix in StrictMode (`strict`)
 * and with the draft's hook unlabelled (`unlabelled`), and the article's test run against both
 * files (`tests`). The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BUG: CapturedRun = CAPTURE.runs.bug;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;
export const STRICT: CapturedRun = CAPTURE.runs.strict;
export const UNLABELLED: CapturedRun = CAPTURE.runs.unlabelled;
export const TESTS: CapturedRun = CAPTURE.runs.tests;

/** An event as the server returns it for a hook: the `ended` mark and the component that made the call. */
export interface HookEvent extends CapturedEvent {
  ended?: boolean;
  origin?: string;
}

interface WaitAnswer {
  events: HookEvent[];
  timedOut: boolean;
}

interface StatusAnswer {
  cursor: string;
  eventsHeld: number;
  labels: Array<{ label: string; source: string; events: number }>;
}

/** One step of the shopper: what they did, what the page showed after it, what the wait returned. */
export interface ShopperStep {
  /** `add antenna` */
  action: string;
  /** What the coupon box held after it: `ORBIT10`, or empty. */
  box: string;
  /** The page's two lines after it: `Coupon: none`, `Total $60`. */
  lines: string[];
  events: HookEvent[];
  timedOut: boolean;
  /** The args the wait was called with. */
  args: Record<string, unknown>;
}

/** A screen line as `shop.mjs` prints it: `add antenna   box ""        | Coupon: none | Total $60`. */
function readScreen(line: string): { action: string; box: string; lines: string[] } {
  const found = /^(.*?)\s+box (".*?")\s*\| (.*)$/.exec(line);
  if (found === null) throw new Error(`A screen line the article cannot read: ${line}`);
  return { action: found[1], box: JSON.parse(found[2]) as string, lines: found[3].split(' | ') };
}

/** A run's four steps, each with the screen printed after it (the first line is the page opening). */
export function stepsOf(run: CapturedRun): ShopperStep[] {
  const waits = run.calls.filter((call) => call.tool === 'wait_for_event');
  return waits.map((call, index) => {
    const answer = call.result as WaitAnswer;
    return { ...readScreen(run.screen[index + 1] ?? ''), events: answer.events, timedOut: answer.timedOut, args: call.args };
  });
}

export function firstStatusOf(run: CapturedRun): StatusAnswer {
  return callOf(run, 'status').result as StatusAnswer;
}

/** The state `get_state` returned at the end. */
export function finalStateOf(run: CapturedRun): Record<string, unknown> {
  return (callOf(run, 'get_state').result as { state: Record<string, unknown> }).state;
}

/** The label of an event: `useState/Coupon draft` is `Coupon draft`. */
export function labelOf(event: CapturedEvent): string {
  return event.type.slice(event.type.indexOf('/') + 1);
}

/** A change as a short line: `+ Cart[1] "antenna"`, `Total 40 → 60`. */
export function changeLine(change: CapturedChange): string {
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** What an event says, in one short line: its change, or that its label ended. */
export function eventLine(event: HookEvent): string {
  if (event.ended === true) return `${labelOf(event)} ended`;
  return (event.changes ?? []).map(changeLine).join(', ');
}

export const BUG_STEPS = stepsOf(BUG);
export const FIXED_STEPS = stepsOf(FIXED);
export const UNLABELLED_STEPS = stepsOf(UNLABELLED);
/** The step the story is about: adding the antenna. */
export const ANTENNA = BUG_STEPS[2];
/** What the shopper typed. */
export const TYPED = BUG_STEPS[1].box;

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** A small count as a sentence writes it: `three`. */
export function inWordsSmall(count: number): string {
  return WORDS[count] ?? String(count);
}

const applyTotal = FIXED_STEPS[3].events.find((event) => labelOf(event) === 'Total')?.changes?.[0];
const fixedLast = readScreen(FIXED.screen[FIXED.screen.length - 1]);

/** The figures the article's sentences read (`<Fact name="usestate.react" />`). */
export const FACTS: Record<string, string> = {
  react: CAPTURE.capturedWith.libraries.react,
  node: CAPTURE.capturedWith.node,
  release: releaseLabel(CAPTURE.capturedWith.release),
  labels: inWordsSmall(firstStatusOf(BUG).labels.length),
  labelsUnlabelled: inWordsSmall(firstStatusOf(UNLABELLED).labels.length),
  fixedAntennaEvents: inWordsSmall(FIXED_STEPS[2].events.length),
  fixedScreen: `box ${shown(fixedLast.box)} | ${fixedLast.lines.join(' | ')}`,
  applyBefore: shown(applyTotal?.before),
  applyAfter: shown(applyTotal?.after),
};
