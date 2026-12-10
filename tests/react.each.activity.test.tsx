import React, { type ComponentType, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { getPodNode } from '../src/handle';
import { Satellite } from '../src/react';
import { storeFor } from '../src/react/readerStore';
import { RowList } from '../src/react/rowList';
import { act, cleanup, render } from './helpers/reactHarness';

/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;

type Task = { id: number; title: string };

/** A promise that never settles: a render that reads it is never committed. */
const NEVER = new Promise<never>(() => {});

function WaitsForever(): null {
  throw NEVER;
}

/** A row with local state, so that a row React mounts again shows `0` again. */
function TaskRow({ task$ }: { task$: Pod<Task> }) {
  const [clicks, setClicks] = React.useState(0);
  return (
    <li>
      <button onClick={() => setClicks((count) => count + 1)}>{task$.title.peek()}</button>
      <span>{clicks}</span>
    </li>
  );
}

describe('<Satellite.Each>: the list of rows on screen', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('is the one React committed, also after React dropped its subscription', () => {
    // (Made as `storeFor` makes them for the list's component, render by render)
    const today = getPodNode(pod([{ id: 1, title: 'Write report' }]));
    const archive = getPodNode(pod([{ id: 2, title: 'Old task' }]));
    const onScreen = storeFor(undefined, RowList, today, false, undefined);
    const unsubscribe = onScreen.subscribeStore(() => {});
    onScreen.commitEffect();
    // A hidden <Activity> destroys the subscription and keeps the committed rows
    unsubscribe();
    // A render for another list that React never commits, then one for the first again
    const preview = storeFor(onScreen, RowList, archive, false, undefined);
    const back = storeFor(preview, RowList, today, false, undefined);

    expect(back).toBe(onScreen);
  });

  it.skipIf(Activity === undefined)(
    'keeps its rows, and their local state, when a hidden list comes back after a render that was never committed',
    () => {
      const ActivityBoundary = Activity!;
      const today$ = pod<Task[]>([{ id: 1, title: 'Write report' }]);
      const archive$ = pod<Task[]>([{ id: 2, title: 'Old task' }]);
      const page = (list$: Pod<Task[]>, mode: 'hidden' | 'visible', waits: boolean) => (
        <>
          <ActivityBoundary mode={mode}>
            <ul>
              <Satellite.Each pod={list$}>{(task$) => <TaskRow task$={task$} />}</Satellite.Each>
            </ul>
          </ActivityBoundary>
          {waits ? <WaitsForever /> : null}
        </>
      );
      const screen = render(page(today$, 'visible', false));
      // Emptied and filled again: the rows are a group of their own, not the first
      act(() => today$.set([]));
      act(() => today$.set([{ id: 1, title: 'Write report' }]));
      act(() => (screen.container.querySelector('button') as HTMLButtonElement).click());
      expect(screen.container.querySelector('span')?.textContent).toBe('1');

      screen.rerender(page(today$, 'hidden', false));
      // Shown again with the archive, in a transition that never commits
      act(() => React.startTransition(() => screen.rerender(page(archive$, 'visible', true))));
      screen.rerender(page(today$, 'visible', false));

      expect(screen.container.querySelector('button')?.textContent).toBe('Write report');
      expect(screen.container.querySelector('span')?.textContent).toBe('1');
    },
  );
});
