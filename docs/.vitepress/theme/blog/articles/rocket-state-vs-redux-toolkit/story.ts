import { callOf, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';
import capture from './captured/capture.json' with { type: 'json' };

/**
 * The story of "Rocket State vs. Redux Toolkit", as its capture tells it: the same cart as a Redux
 * Toolkit store with the reporter (`redux`), as the slice's reducer in a reducer pod (`pod`), as a
 * plain pod (`plain`), and a Redux account beside the cart pod in one session (`both`); what runs
 * on one dispatch (`counts`); and where the stored benchmark ran (`setting`). Node draws the cover
 * from this file, so it imports only what Node can load: the benchmark's rows are read in
 * `figures.ts`.
 */
export const CAPTURE = capture as unknown as Capture;
export const REDUX: CapturedRun = CAPTURE.runs.redux;
export const POD: CapturedRun = CAPTURE.runs.pod;
export const BOTH: CapturedRun = CAPTURE.runs.both;

/** An event as `wait_for_event` returned it, with who made it and what woke it. */
export interface WaitedEvent extends CapturedEvent {
  origin?: string;
  triggeredBy?: string[];
  action?: { type: string; payload?: unknown };
  changed?: string[];
}

/** The events a run's `wait_for_event` call returned: what the click did. */
export function waitedEvents(run: CapturedRun): WaitedEvent[] {
  return (callOf(run, 'wait_for_event').result as { events: WaitedEvent[] }).events;
}

/** A change as a short line: `+ Cart.items[1] antenna`, `Item count 1 → 2`. */
export function changeLine(change: CapturedChange): string {
  const shown = (value: unknown) => {
    if (value !== null && typeof value === 'object' && 'id' in value) return String((value as { id: unknown }).id);
    return JSON.stringify(value);
  };
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** What one dispatch ran, as the counts run printed it. */
export interface DispatchCount {
  label: string;
  fieldReads: number;
  fieldRenders: number;
  countRenders: number;
}

export const COUNTS: DispatchCount[] = CAPTURE.runs.counts.screen.map((line) => {
  const [label, counts] = line.split(' | ');
  return { label, ...(JSON.parse(counts) as Omit<DispatchCount, 'label'>) };
});

/** Where the stored benchmark ran, as its own result file says: `machine`, `@reduxjs/toolkit`, ... */
export const SETTING: Record<string, string> = Object.fromEntries(
  CAPTURE.runs.setting.screen.map((line) => line.split(' | ') as [string, string]),
);
