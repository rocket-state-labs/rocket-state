import { callOf, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';
import capture from './captured/capture.json' with { type: 'json' };

/**
 * The story of "Rocket State vs. Legend-State", as its capture tells it: the same todo app on
 * Rocket State and both lines of Legend-State, eleven writes, and what rendered after each
 * (`counts`); a write against an object already held (`snapshots`); a Legend-State observable and
 * a pod in one session (`agent`); and the stored benchmark's rows (`bench`). Node draws the cover
 * from this file, so it imports only what Node can load.
 */
export const CAPTURE = capture as unknown as Capture;

/** What one write did in one app: the rows whose body ran, the title leaves, the rest. */
export interface StepResult {
  library: string;
  step: number;
  title: string;
  rows: number[];
  titles: number[];
  others: string[];
}

const idsOf = (text: string) => (text === '-' ? [] : text.split(' ').map(Number));

export const COUNTED: StepResult[] = CAPTURE.runs.counts.screen.map((line) => {
  const [library, step, rows, titles, others] = line.split(' | ');
  const space = step.indexOf(' ');
  const rest = others.replace('other: ', '');
  return {
    library,
    step: Number(step.slice(0, space)),
    title: step.slice(space + 1),
    rows: idsOf(rows.replace('rows: ', '')),
    titles: idsOf(titles.replace('titles: ', '')),
    others: rest === '-' ? [] : rest.split(', '),
  };
});

/** The three apps, in the order the run made them: `Rocket State 0.1.0-alpha.0`, ... */
export const LIBRARIES: string[] = [...new Set(COUNTED.map((row) => row.library))];
export const STEPS: string[] = COUNTED.filter((row) => row.library === LIBRARIES[0]).map((row) => row.title);

/** One line of the held-object run, read into its parts. */
export interface Held {
  library: string;
  beforeName: string;
  isSameRoot: boolean;
  isSameUser: boolean;
  isSameSettings: boolean;
}

export const HELD: Held[] = CAPTURE.runs.snapshots.screen.map((line) => {
  const [library, rest] = line.split(': before.user.name = ');
  const flag = (name: string) => new RegExp(`${name}: (true|false)`).exec(rest)?.[1] === 'true';
  return {
    library,
    beforeName: rest.split(';')[0],
    isSameRoot: flag('after === before'),
    isSameUser: flag('after.user === before.user'),
    isSameSettings: flag('after.settings === before.settings'),
  };
});

/** An event as `wait_for_event` returned it, with who made it and what woke it. */
export interface WaitedEvent extends CapturedEvent {
  origin?: string;
  triggeredBy?: string[];
}

const [cartWait, wishlistWait] = CAPTURE.runs.agent.calls.filter((call) => call.tool === 'wait_for_event');
export const LEGEND_EVENTS = (cartWait.result as { events: WaitedEvent[] }).events.filter((event) => event.type.startsWith('legend/Cart'));
export const POD_EVENTS = (wishlistWait.result as { events: WaitedEvent[] }).events;

/** A change as a short line: `+ Cart (Legend).items[1] fuel-cell`. */
export function changeLine(change: CapturedChange): string {
  const shown = (value: unknown) => {
    if (value !== null && typeof value === 'object' && 'id' in value) return String((value as { id: unknown }).id);
    return JSON.stringify(value);
  };
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** The stored benchmark's rows the article quotes: Rocket State, Legend-State 2, Legend-State 3. */
export interface BenchRow {
  id: string;
  name: string;
  unit: string;
  means: number[];
}

const benchLines = CAPTURE.runs.bench.screen;
export const BENCH_MACHINE = (benchLines[0] ?? '').replace('machine | ', '');
export const BENCH_ROWS: BenchRow[] = benchLines.slice(1).map((line) => {
  const [id, name, unit, , ...means] = line.split(' | ');
  return { id, name, unit, means: means.map(Number) };
});

/** The synced run's status, to say the session was one: its app's name. */
export const SYNCED_APP = (callOf(CAPTURE.runs.synced, 'status').result as { app?: string }).app ?? '';
