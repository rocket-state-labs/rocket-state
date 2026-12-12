// run.tsx: runs every approach through the same steps and prints, for each step, how many times
// each kind of component ran, what React's <Profiler> saw committed, and what the page shows.
// Counts only, no timings.
import { newRoot } from './dom.ts';
import { act, Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import { contextInline } from './context-inline.tsx';
import { contextMemo } from './context-memo.tsx';
import { contextPlain } from './context-plain.tsx';
import { contextSplit } from './context-split.tsx';
import { rocketHooks, rocketLeaves } from './rocket-apps.tsx';
import { controls, options, probe, type Approach } from './shared.tsx';
import { zustandNarrow, zustandWhole } from './zustand-apps.tsx';

const approaches: Record<string, Approach> = {
  'context-plain': contextPlain,
  'context-memo': contextMemo,
  'context-split': contextSplit,
  'context-inline-value': contextInline,
  'zustand-narrow': zustandNarrow,
  'zustand-whole-list': zustandWhole,
  'rocket-leaves': rocketLeaves,
  'rocket-hooks': rocketHooks,
};

// What the page shows, read from the DOM. Every approach must show the same thing after the same step.
function readPage(place: HTMLElement): string {
  const rows = [...place.querySelectorAll('li')];
  const box = (row: Element) => row.querySelector('input') as HTMLInputElement;
  return JSON.stringify({
    header: place.querySelector('h1')?.textContent,
    theme: place.querySelector('p')?.textContent,
    done: rows.filter((row) => box(row).checked).length,
    row3: `${box(rows[2]).checked} ${rows[2].querySelector('span')?.textContent}`,
  });
}

export interface RunOptions {
  /** Wrap the shell's three children in React.memo. */
  memoChildren?: boolean;
  /** Finish the nine open todos as nine separate writes in one event, not one batched write. */
  finishOneByOne?: boolean;
}

export async function runAll({
  memoChildren = false,
  finishOneByOne = false,
}: RunOptions = {}): Promise<void> {
  options.memoChildren = memoChildren;
  const steps: Array<{ name: string; run: () => void }> = [
    { name: 'toggle one todo (#3)', run: () => controls.toggle(3) },
    { name: "edit that todo's title", run: () => controls.rename(3, 'Todo 3, edited') },
    { name: 'change the theme (not a todo)', run: () => controls.setTheme('light') },
    finishOneByOne
      ? {
          name: 'finish the 9 open todos, one write each, in one event',
          run: () => [5, 7, 9, 11, 13, 15, 17, 19, 1].forEach((id) => controls.toggle(id)),
        }
      : { name: 'finish all 9 open todos in one batch', run: () => controls.finishAll() },
    { name: 'the app shell re-renders for its own reason', run: () => controls.tickApp() },
    {
      name: 'the Context provider re-renders for a reason that is not in its value',
      run: () => controls.tickProvider(),
    },
  ];
  const rowsCommitted = () =>
    [...probe.commits.keys()].filter((key) => key.startsWith('Row:')).length;

  for (const [name, approach] of Object.entries(approaches)) {
    approach.reset?.();
    let rootCommits = 0;
    const place = newRoot();
    const root = createRoot(place);
    await act(async () =>
      root.render(
        <Profiler id="root" onRender={(_id, phase) => (rootCommits += phase === 'mount' ? 0 : 1)}>
          {approach.element()}
        </Profiler>,
      ),
    );
    for (const step of steps) {
      probe.reset();
      rootCommits = 0;
      await act(async () => step.run());
      const renders = (key: string) => probe.renders.get(key) ?? 0;
      const counts = {
        App: renders('App'),
        Header: renders('Header'),
        ThemeBadge: renders('ThemeBadge'),
        TodoList: renders('TodoList'),
        'Row fn runs': renders('Row'),
        'Checkbox leaf': renders('Checkbox'),
        'Title leaf': renders('Title'),
        'rows with a committed update (Profiler)': rowsCommitted(),
        'Header Profiler': probe.commits.get('Header') ?? 0,
        'ThemeBadge Profiler': probe.commits.get('ThemeBadge') ?? 0,
        'root commits': rootCommits,
        page: readPage(place),
      };
      console.log(`${name} | ${step.name} | ${JSON.stringify(counts)}`);
    }
    await act(async () => root.unmount());
  }
}
