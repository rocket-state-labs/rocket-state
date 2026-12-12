import { callOf, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';
import capture from './captured/capture.json' with { type: 'json' };

/**
 * The story of "State Management in the AI Era: Why We Built Rocket State", as its capture tells
 * it: a cart whose free shipping does not apply at exactly $50 (`buggy`) and the same cart fixed
 * (`fixed`), what React rendered for each write (`counts`), the same cart in Zustand (`zustand`)
 * and a Zustand store beside a pod in one session (`twoKinds`). The cover, the visuals and the
 * figures are all read from here. (Node draws the cover from this file, so it imports only what
 * Node can load: the repository's own figures are read in `figures.ts`.)
 */
export const CAPTURE = capture as unknown as Capture;
export const BUGGY: CapturedRun = CAPTURE.runs.buggy;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;
export const ZUSTAND: CapturedRun = CAPTURE.runs.zustand;
export const TWO_KINDS: CapturedRun = CAPTURE.runs.twoKinds;

/** An event as `wait_for_event` returned it, with what woke a reaction. */
export interface WaitedEvent extends CapturedEvent {
  origin?: string;
  triggeredBy?: string[];
}

/** The events a run's `wait_for_event` call returned: what the second click did. */
export function waitedEvents(run: CapturedRun): WaitedEvent[] {
  return (callOf(run, 'wait_for_event').result as { events: WaitedEvent[] }).events;
}

/** The screen line a run printed: 0 when the page opened, 1 after the first click, 2 after the second. */
export function screenOf(run: CapturedRun, moment: 0 | 1 | 2): string {
  return run.screen[moment] ?? '';
}

/** `Total $50, shipping $5.00` as its two halves, for a drawing that lights one of them. */
export function halvesOf(line: string): { total: string; shipping: string } {
  const [total, shipping] = line.split(', ');
  return { total: total ?? '', shipping: shipping ?? '' };
}

/** A change as a short line: `+ Cart.items[1] antenna`, `Total 30 → 50`. */
export function changeLine(change: CapturedChange): string {
  const shown = (value: unknown) => {
    if (value !== null && typeof value === 'object' && 'id' in value) return String((value as { id: unknown }).id);
    return JSON.stringify(value);
  };
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** What the agent read with `get_state` after the click: `{ Total: 50, Shipping: { fee: 5 } }`. */
export function stateAfter(run: CapturedRun): { Total: number; Shipping: { fee: number } } {
  return (callOf(run, 'get_state').result as { values: { Total: number; Shipping: { fee: number } } }).values;
}

// ------------------------------------------------------------- render counts

export const COMPONENTS = ['CartBadge', 'TotalLabel', 'CouponField', 'Shop'] as const;
export type ComponentName = (typeof COMPONENTS)[number];

export interface CountedWrite {
  /** As the run printed it: `addToCart (antenna)`. */
  write: string;
  /** Updates so far of each component, and Shop's own renders. */
  counts: Record<ComponentName, number>;
}

/** The counts run's lines: `addToCart (antenna): {"CartBadge":2,...}`. */
export const COUNTED: CountedWrite[] = CAPTURE.runs.counts.screen.map((line) => {
  const split = line.indexOf(': ');
  return { write: line.slice(0, split), counts: JSON.parse(line.slice(split + 2)) as Record<ComponentName, number> };
});

