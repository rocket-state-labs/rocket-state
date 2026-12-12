import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "React State Management Without Unnecessary Re-Renders" says of its capture holds, and
 * these files are the ones the capture ran: every setup shows the same page after every step, the
 * body counters and React's <Profiler> agree, the counts are the ones the tables read, React.memo
 * on the shell's children brings the shell's step to 0, nine writes in one event count as one
 * batch, and a batch outside React runs a reaction once. Running the apps again prints the same.
 */
interface Counts {
  App: number;
  Header: number;
  ThemeBadge: number;
  TodoList: number;
  'Row fn runs': number;
  'Checkbox leaf': number;
  'Title leaf': number;
  'rows with a committed update (Profiler)': number;
  'Header Profiler': number;
  'ThemeBadge Profiler': number;
  page: string;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/react-state-without-unnecessary-re-renders/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'all' | 'memoChildren' | 'oneByOne' | 'batching', { screen: string[] }>;
};

const parse = (run: 'all' | 'memoChildren' | 'oneByOne') =>
  capture.runs[run].screen.map((line) => {
    const [setup, step, counts] = line.split(' | ');
    return { setup, step, counts: JSON.parse(counts) as Counts };
  });
const ran = (counts: Counts, withShell: boolean) =>
  (withShell ? counts.App : 0) +
  counts.Header +
  counts.TodoList +
  counts.ThemeBadge +
  counts['Row fn runs'] +
  counts['Checkbox leaf'] +
  counts['Title leaf'];
/** Each setup's totals for the six steps, the shell left out of its own step. */
function totalsOf(run: 'all' | 'memoChildren' | 'oneByOne'): Record<string, number[]> {
  const totals: Record<string, number[]> = {};
  for (const { setup, step, counts } of parse(run)) {
    (totals[setup] ??= []).push(ran(counts, !step.startsWith('the app shell')));
  }
  return totals;
}

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the same page in every setup after every step', () => {
    const pagesByStep = new Map<string, Set<string>>();
    for (const { step, counts } of parse('all')) {
      pagesByStep.set(step, (pagesByStep.get(step) ?? new Set()).add(counts.page));
    }
    for (const pages of pagesByStep.values()) expect(pages.size).toBe(1);
  });

  it('has the body counters and the Profiler agree on every result', () => {
    for (const { setup, step, counts } of parse('all')) {
      expect(counts.Header, `${setup}: ${step}`).toBe(counts['Header Profiler']);
      expect(counts.ThemeBadge, `${setup}: ${step}`).toBe(counts['ThemeBadge Profiler']);
      // A leaf row commits when one of its leaves ran
      const rowsThatRan =
        setup === 'rocket-leaves'
          ? Math.min(counts['Checkbox leaf'] + counts['Title leaf'], 20)
          : counts['Row fn runs'];
      expect(rowsThatRan, `${setup}: ${step}`).toBe(
        counts['rows with a committed update (Profiler)'],
      );
    }
  });

  it('holds the counts of the tables', () => {
    expect(totalsOf('all')).toEqual({
      'context-plain': [23, 23, 23, 23, 23, 0],
      'context-memo': [4, 4, 3, 12, 3, 0],
      'context-split': [3, 3, 1, 11, 3, 0],
      'context-inline-value': [4, 4, 3, 12, 3, 3],
      'zustand-narrow': [2, 1, 1, 10, 23, 0],
      'zustand-whole-list': [3, 2, 1, 11, 3, 0],
      'rocket-leaves': [2, 1, 1, 10, 63, 0],
      'rocket-hooks': [2, 1, 1, 10, 23, 0],
    });
  });

  it('has the fewest that changed on screen as the fewest any setup ran', () => {
    const totals = Object.values(totalsOf('all'));
    expect([0, 1, 2, 3].map((step) => Math.min(...totals.map((each) => each[step])))).toEqual([
      2, 1, 1, 10,
    ]);
  });

  it('brings the shell’s own step to 0 with React.memo on its children', () => {
    for (const each of Object.values(totalsOf('memoChildren'))) expect(each[4]).toBe(0);
  });

  it('counts nine writes in one event as one batch', () => {
    expect(totalsOf('oneByOne')).toEqual(totalsOf('all'));
  });

  it('runs a reaction outside React once for a batch, and nine times without', () => {
    const [nine, batched, nineSets, oneSet] = capture.runs.batching.screen;
    expect(nine).toContain('satellite ran 9 time(s) and saw open counts [8,7,6,5,4,3,2,1,0]');
    expect(batched).toContain('satellite ran 1 time(s) and saw open counts [0]');
    expect(nineSets).toContain('subscribe listener called 9 time(s)');
    expect(oneSet).toContain('subscribe listener called 1 time(s)');
  });
});

describe('the apps of the article', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function printedBy(app: string): Promise<string[]> {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    await import(app);
    return printed;
  }

  it('prints the same counts when run again', async () => {
    expect(await printedBy('./run-all.tsx')).toEqual(capture.runs.all.screen);
    expect(await printedBy('./run-memo-children.tsx')).toEqual(capture.runs.memoChildren.screen);
    expect(await printedBy('./run-one-by-one.tsx')).toEqual(capture.runs.oneByOne.screen);
  });
});
