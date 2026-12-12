import type { Capture } from '../capture.ts';
import capture from './captured/capture.json' with { type: 'json' };

/**
 * The story of "React State Management Without Unnecessary Re-Renders", as its capture tells it:
 * one todo tree written eight ways, the same six steps on each, and how many components ran after
 * each (`all`); the same with the shell's children in React.memo (`memoChildren`) and with nine
 * separate writes in place of one batch (`oneByOne`); and how often a reaction outside React ran
 * (`batching`). The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;

export const SETUPS = [
  'context-plain',
  'context-memo',
  'context-split',
  'context-inline-value',
  'zustand-narrow',
  'zustand-whole-list',
  'rocket-leaves',
  'rocket-hooks',
] as const;
export type Setup = (typeof SETUPS)[number];

/** What one step ran in one setup, as the runner printed it. */
export interface Counts {
  App: number;
  Header: number;
  ThemeBadge: number;
  TodoList: number;
  'Row fn runs': number;
  'Checkbox leaf': number;
  'Title leaf': number;
  'rows with a committed update (Profiler)': number;
}

export interface StepCount {
  setup: Setup;
  step: string;
  counts: Counts;
  /** Every component function that ran, the shell left out of its own step. */
  total: number;
}

type RunName = 'all' | 'memoChildren' | 'oneByOne';

function countsOf(run: RunName): StepCount[] {
  return CAPTURE.runs[run].screen.map((line) => {
    const [setup, step, json] = line.split(' | ');
    const counts = JSON.parse(json) as Counts;
    const withShell = !step.startsWith('the app shell');
    const total =
      (withShell ? counts.App : 0) +
      counts.Header +
      counts.TodoList +
      counts.ThemeBadge +
      counts['Row fn runs'] +
      counts['Checkbox leaf'] +
      counts['Title leaf'];
    return { setup: setup as Setup, step, counts, total };
  });
}

export const ALL = countsOf('all');
export const MEMO_CHILDREN = countsOf('memoChildren');

/** The steps, in the order the runner made them: toggle, title, theme, finish, shell, provider. */
export const STEP_NAMES: string[] = ALL.filter((row) => row.setup === SETUPS[0]).map((row) => row.step);

/** A setup's result at a step (0 toggle, 1 title, 2 theme, 3 finish, 4 shell, 5 provider). */
export function countAt(rows: StepCount[], setup: Setup, step: number): StepCount {
  const found = rows.filter((row) => row.setup === setup)[step];
  if (found === undefined) throw new Error(`No count for ${setup} at step ${step}`);
  return found;
}

/** The batching run, read: how many times the reaction ran, and the open counts it saw. */
export interface BatchLine {
  label: string;
  runs: number;
  seen: number[];
}

export const BATCHING: BatchLine[] = CAPTURE.runs.batching.screen.map((line) => {
  const runs = Number(/(?:ran|called) (\d+) time/.exec(line)?.[1] ?? 0);
  const seen = JSON.parse(/saw open counts (\[[^\]]*\])/.exec(line)?.[1] ?? '[]') as number[];
  return { label: line.split(':')[0], runs, seen };
});
