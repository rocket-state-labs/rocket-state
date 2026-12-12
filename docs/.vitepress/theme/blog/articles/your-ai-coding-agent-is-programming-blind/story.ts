import capture from './captured/capture.json' with { type: 'json' };
import { eventsOf, inWords, shown, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "Your AI Coding Agent Is Programming Blind", as its capture tells it: the cart's
 * three writes in the run with the bug (`replace`) and the run with the fix (`merge`), and what
 * the screen showed after each. The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const REPLACE: CapturedRun = CAPTURE.runs.replace;
export const MERGE: CapturedRun = CAPTURE.runs.merge;

export interface CartWrite {
  event: CapturedEvent;
  /** The action's name: `cart/add`. */
  action: string;
  /** What the screen showed after it: `Cart (1)`. */
  badge: string;
}

/** The badge as the screen printed it, without the `screen: ` the demo puts before it. */
function badgeOf(line: string): string {
  return line.replace(/^screen: /, '');
}

/** A run's writes, in order, each with the screen line printed after it (the first line is the page opening). */
export function writesOf(run: CapturedRun): CartWrite[] {
  return eventsOf(run).map((event, index) => ({
    event,
    action: event.action?.type ?? event.type,
    badge: badgeOf(run.screen[index + 1] ?? ''),
  }));
}

/** The badge the screen showed last. */
export function finalBadgeOf(run: CapturedRun): string {
  return badgeOf(run.screen[run.screen.length - 1] ?? '');
}

/** A change as a short line, the store's label left out: `+ items[0] "fuel-cell"`, `loaded false → true`. */
export function changeLine(change: { path: string; before?: unknown; after?: unknown }, label = 'Cart'): string {
  const path = change.path.replace(new RegExp(`^${label}\\.`), '');
  if (!('before' in change)) return `+ ${path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${path} ${shown(change.before)}`;
  return `${path} ${shown(change.before)} → ${shown(change.after)}`;
}

const [ADD, STOCK, LOADED] = writesOf(REPLACE);
export { ADD, LOADED, STOCK };

/** The milliseconds of a write, as a sentence prints them. */
export function msOf(write: CartWrite): string {
  return inWords(write.event.msSinceSessionStart);
}

/**
 * The release the capture was made with, as the site names a version (`0.1 alpha`): the server
 * built from this repository, which reports the series' first version.
 */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="blind.loadedAfterClick" />`). */
export const FACTS: Record<string, string> = {
  clickMs: msOf(ADD),
  stockMs: msOf(STOCK),
  loadedMs: msOf(LOADED),
  loadedAfterClick: inWords(LOADED.event.msSinceSessionStart - ADD.event.msSinceSessionStart),
  zustand: CAPTURE.capturedWith.libraries.zustand,
  node: CAPTURE.capturedWith.node,
  release: releaseLabel(CAPTURE.capturedWith.release),
  finalBadge: finalBadgeOf(REPLACE),
  fixedBadge: finalBadgeOf(MERGE),
};
