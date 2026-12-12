import capture from './captured/capture.json' with { type: 'json' };
import { callOf, type Capture, type CapturedChange, type CapturedRun } from '../capture.ts';

/**
 * The story of "We Didn't Need Another State Management Library", as its capture tells it: one
 * click on "Save for later" wrote to a Valtio store and to pods, and one `wait_for_event` returned
 * the four events, the pods' with their origin and what woke each reaction, the Valtio store's
 * with the paths that changed. The cover, the visuals and the figures are read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const RUN: CapturedRun = CAPTURE.runs['save-for-later'];

export interface ReportedEvent {
  id: number;
  msSinceSessionStart: number;
  type: string;
  origin?: string;
  triggeredBy?: string[];
  changes?: CapturedChange[];
}

export const STATUS = callOf(RUN, 'status');
export const WAITED = callOf(RUN, 'wait_for_event');
export const EVENTS = (WAITED.result as { events: ReportedEvent[] }).events;

function eventOf(type: string): ReportedEvent {
  const found = EVENTS.find((event) => event.type === type);
  if (found === undefined) throw new Error(`The click reported no "${type}" event`);
  return found;
}

export const SAVED = eventOf('pod/Saved');
export const SAVED_TOTAL = eventOf('computedPod/Saved total');
export const SAVED_BADGE = eventOf('satellite/Saved badge');
export const CART = eventOf('valtio/Cart');

/** The label of an event without its kind: `Saved total` of `computedPod/Saved total`. */
export const labelOf = (event: ReportedEvent) => event.type.slice(event.type.indexOf('/') + 1);

/** A change as a short line, the label left out: `+ items[1] fuel-cell`, `total 40 → 0`. */
export function changeLine(change: CapturedChange, label: string): string {
  const path = change.path === label ? '' : change.path.replace(new RegExp(`^${label}\\.`), '');
  const shown = (value: unknown) => {
    if (typeof value === 'object' && value !== null && 'id' in value) return String((value as { id: unknown }).id);
    return JSON.stringify(value);
  };
  const where = path === '' ? '' : `${path} `;
  if (!('before' in change)) return `+ ${where}${shown(change.after)}`;
  if (!('after' in change)) return `- ${where}${shown(change.before)}`;
  return `${where}${shown(change.before)} → ${shown(change.after)}`;
}

/** The figures the article's sentences read (`<Fact name="understand.valtio" />`). */
export const FACTS: Record<string, string> = {
  valtio: CAPTURE.capturedWith.libraries.valtio,
  node: CAPTURE.capturedWith.node,
  release: CAPTURE.capturedWith.release,
  origin: SAVED.origin ?? '',
};
