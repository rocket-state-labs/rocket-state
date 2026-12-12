import type { TimelineData } from './types.ts';

/**
 * Where everything of a timeline goes, worked out once from its data: a pure function, so the
 * first frame the server renders is the drawing at its final size, and a step only lights what is
 * already placed.
 */
export const TIMELINE_WIDTH = 640;
const LINE = 14;

export interface PlacedEvent {
  x: number;
  /** Where its action's name is centred: on the marker, moved in from an edge if it would leave the drawing. */
  actionX: number;
  /** Where its changes are centred, the same way. */
  changesX: number;
  /** The y of each change line, top to bottom. */
  changeYs: number[];
  /** Its badge's pill: wide enough for the badge's text, centred on the marker, moved in from an edge. */
  badgeX: number;
  badgeWidth: number;
}

export interface PlacedRun {
  labelY: number;
  axisY: number;
  actionY: number;
  badgeY: number;
  events: PlacedEvent[];
}

export interface TimelineLayout {
  left: number;
  right: number;
  height: number;
  runs: PlacedRun[];
  /** The dashed arrow's line and its label, under the first run. */
  arrowY: number;
  originY: number;
  ticks: Array<{ x: number; label: string; anchor: 'start' | 'middle' | 'end' }>;
  ticksY: number;
  xOf: (at: number) => number;
}

/** A code type's letter is about this share of its size wide. */
const LETTER = 0.6;
/** A badge's letter, in the text face at its weight, is at most this share of its size wide. */
const BADGE_LETTER = 0.62;

/** The centre of a text of `width` near `x`, moved in so that it stays between the edges. */
function centreWithin(x: number, width: number, left: number, right: number): number {
  return Math.min(Math.max(x, left + width / 2), right - width / 2);
}

function anchorAt(x: number, left: number, right: number): 'start' | 'middle' | 'end' {
  if (x > right - 40) return 'end';
  if (x < left + 40) return 'start';
  return 'middle';
}

export function layOutTimeline(data: TimelineData): TimelineLayout {
  const left = data.runs.some((run) => run.label !== undefined) ? 88 : 24;
  const right = TIMELINE_WIDTH - 16;
  const xOf = (at: number) => left + ((at - data.from) / (data.to - data.from)) * (right - left);
  const mostChanges = Math.max(1, ...data.runs.flatMap((run) => run.events.map((event) => event.changes.length)));
  const changesHeight = mostChanges * LINE;
  let top = 6;
  const runs: PlacedRun[] = data.runs.map((run) => {
    const actionY = top + changesHeight + 18;
    const axisY = actionY + 18;
    const placed: PlacedRun = {
      labelY: axisY + 4,
      axisY,
      actionY,
      badgeY: axisY + 16,
      events: run.events.map((event) => {
        const x = xOf(event.at);
        const longest = Math.max(10, ...event.changes.map((change) => change.length));
        // The badge's text is 11.5px and semibold: a little wider than the code type's letter
        const badgeWidth = Math.max(72, Math.ceil(event.badge.length * 11.5 * BADGE_LETTER) + 24);
        return {
          x,
          actionX: centreWithin(x, event.label.length * 12 * LETTER, left, right),
          changesX: centreWithin(x, longest * 11.5 * LETTER, left, right),
          changeYs: event.changes.map((_, index) => top + 10 + index * LINE),
          badgeX: centreWithin(x, badgeWidth, left, right),
          badgeWidth,
        };
      }),
    };
    top = placed.badgeY + 24 + 22;
    return placed;
  });
  const lastBadge = runs[runs.length - 1].badgeY + 24;
  const hasArrow = data.arrow !== undefined;
  const arrowY = lastBadge + 22;
  const originY = arrowY + 22;
  const ticksY = (hasArrow ? originY : lastBadge) + 24;
  const step = (data.to - data.from) / 4;
  const ticks = [0, 1, 2, 3, 4].map((index) => {
    const at = data.from + step * index;
    const x = xOf(at);
    if (index === 4) return { x, label: `${at.toLocaleString('en-US')} ${data.unit}`, anchor: 'end' as const };
    return { x, label: at.toLocaleString('en-US'), anchor: anchorAt(x, left, right) };
  });
  return { left, right, height: ticksY + 6, runs, arrowY, originY, ticks, ticksY, xOf };
}
