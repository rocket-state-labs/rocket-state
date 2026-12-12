import { inWords } from '../capture.ts';
import { screenOf, type Step } from './story.ts';
import type { CapturedRun } from '../capture.ts';

/**
 * Where the article's own drawings put things: lanes of stores on one axis of milliseconds after
 * the first click, and bars of the shipping the page showed. Pure functions of the capture, so
 * the first frame the server renders is the drawing at its final size.
 */
export const WIDTH = 640;
export const RIGHT = WIDTH - 16;

export interface Axis {
  left: number;
  to: number;
  xOf: (ms: number) => number;
  ticks: Array<{ x: number; label: string; anchor: 'start' | 'middle' | 'end' }>;
}

/** An axis from 0 to `to` milliseconds between `left` and the drawing's right edge, ticked in quarters. */
export function axisOf(left: number, to: number): Axis {
  const xOf = (ms: number) => left + (ms / to) * (RIGHT - left);
  const ticks = [0, 1, 2, 3, 4].map((index) => {
    const at = (to / 4) * index;
    const anchor: 'start' | 'middle' | 'end' = index === 0 ? 'start' : index === 4 ? 'end' : 'middle';
    return { x: xOf(at), label: index === 4 ? `${inWords(at)} ms` : inWords(at), anchor };
  });
  return { left, to, xOf, ticks };
}

/** The next round end for an axis that must reach `ms`: 1,000 for 905. */
export function axisEnd(ms: number, round = 250): number {
  return Math.ceil((ms + 1) / round) * round;
}

/** A lane of a store, or of one entry of the cache. */
export type LaneId = 'Cart' | 'q1' | 'q2' | 'Ui';

export function laneOf(step: Step): LaneId {
  if (step.store !== 'Queries') return step.store;
  return step.queryKey === '["shipping",1]' ? 'q1' : 'q2';
}

/**
 * Each event's x on its lane. Events of one lane that land within a few pixels of each other
 * (the cache's `added` and `fetch` share a millisecond) are set side by side, in their order.
 */
export function placeMarkers(steps: Step[], axis: Axis, gap = 21): Map<number, number> {
  const placed = new Map<number, number>();
  const lastOnLane = new Map<LaneId, number>();
  for (const step of steps) {
    const lane = laneOf(step);
    const previous = lastOnLane.get(lane);
    const x = previous === undefined ? axis.xOf(step.offset) : Math.max(axis.xOf(step.offset), previous + gap);
    placed.set(step.number, x);
    lastOnLane.set(lane, x);
  }
  return placed;
}

/** A stretch of a bar: what the page showed from `from` to `to`, and whether it was right. */
export interface Segment {
  from: number;
  to: number;
  text: string;
  state: 'none' | 'right' | 'wrong';
}

/** The shipping the page showed over a run, from the first click to the end of the axis. */
export function shippingBar(steps: Step[], end: number): Segment[] {
  const copies = steps.filter((step) => step.action === 'ui/shippingCopied');
  const segments: Segment[] = [{ from: 0, to: copies[0]?.offset ?? end, text: 'no quote yet', state: 'none' }];
  copies.forEach((copy, index) => {
    const changes = copy.event.changes ?? [];
    const whole = changes.find((change) => change.path === 'Ui.shipping')?.after as { cost?: number } | undefined;
    const cost = whole?.cost ?? changes.find((change) => change.path === 'Ui.shipping.cost')?.after;
    segments.push({
      from: copy.offset,
      to: copies[index + 1]?.offset ?? end,
      text: `shipping ${String(cost)}`,
      state: copy.ruleHolds ? 'right' : 'wrong',
    });
  });
  return segments;
}

/** The total the page showed last in a run. */
export function finalTotal(run: CapturedRun): string {
  const screen = screenOf(run);
  return screen[screen.length - 1].total;
}
