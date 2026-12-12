import { callOf, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';
import capture from './captured/capture.json' with { type: 'json' };

/**
 * The story of "Rocket State vs. Zustand", as its capture tells it: the same cart in Zustand with
 * selectors (A), with a bare hook (B) and in pods (C), the same five writes, and which components
 * ran (`counts`); a selector that returns a new object (`pitfall`); the bridge between a store and
 * a pod (`bridge`); and one coupon applied to a Zustand cart and a pod cart in one session
 * (`coupon`). Node draws the cover from this file, so it imports only what Node can load: the
 * benchmark's rows are read in `figures.ts`.
 */
export const CAPTURE = capture as unknown as Capture;
export const COUPON: CapturedRun = CAPTURE.runs.coupon;

export const COMPONENTS = ['CartBadge', 'Total', 'CouponField', 'UserName', 'ThemeLabel'] as const;
export type ComponentName = (typeof COMPONENTS)[number];
export type Variant = 'A' | 'B' | 'C';

export const VARIANT_NAMES: Record<Variant, string> = {
  A: 'Zustand, selectors',
  B: 'Zustand, no selector',
  C: 'Pods',
};

/** One write of the counts run: which components ran after it, and how many computing calls. */
export interface CountedWrite {
  variant: Variant;
  write: string;
  ran: ComponentName[];
  computeCalls: number;
}

/** The counts run's lines: `A | rename the user | ran: UserName | computeCalls: 2`. */
export const COUNTED: CountedWrite[] = CAPTURE.runs.counts.screen
  .filter((line) => line.includes('| ran: '))
  .map((line) => {
    const [variant, write, ran, calls] = line.split(' | ');
    const names = ran.replace('ran: ', '');
    return {
      variant: variant as Variant,
      write,
      ran: names === 'none' ? [] : (names.split(', ') as ComponentName[]),
      computeCalls: Number(calls.replace('computeCalls: ', '')),
    };
  });

/** The five writes, in the order the run made them. */
export const WRITES: string[] = COUNTED.filter((row) => row.variant === 'A').map((row) => row.write);

export function countOf(variant: Variant, write: string): CountedWrite {
  const found = COUNTED.find((row) => row.variant === variant && row.write === write);
  if (found === undefined) throw new Error(`The counts run has no line for ${variant}, ${write}`);
  return found;
}

/** An event as `wait_for_event` returned it, with who made it and what woke it. */
export interface WaitedEvent extends CapturedEvent {
  origin?: string;
  triggeredBy?: string[];
}

/** The coupon run's events: the store's first, then the pods'. */
export const COUPON_EVENTS: WaitedEvent[] = (callOf(COUPON, 'wait_for_event').result as { events: WaitedEvent[] }).events;
export const STORE_EVENTS = COUPON_EVENTS.filter((event) => event.type.startsWith('zustand/'));
export const POD_EVENTS = COUPON_EVENTS.filter((event) => !event.type.startsWith('zustand/'));

/** A change as a short line: `ZustandCart.coupon "" → "ORBIT10"`, `PodTotal 40 → 36`. */
export function changeLine(change: CapturedChange): string {
  const shown = (value: unknown) => JSON.stringify(value);
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** The bridge run's line after the rename: its screen and how many times each component ran. */
export function bridgeAfterRename(): { screen: string; renders: { Greeting: number; Banner: number } } {
  const [, screen, counts] = (CAPTURE.runs.bridge.screen[1] ?? '').split(' | ');
  return { screen: screen.replace('screen: ', ''), renders: JSON.parse(counts) as { Greeting: number; Banner: number } };
}
