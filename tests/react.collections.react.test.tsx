import React, { StrictMode, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import { EntryRows } from '../src/collections/react/entryRows';
import { getPodNode } from '../src/handle';
import { Satellite, startHydration } from '../src/react';
import { storeFor } from '../src/react/readerStore';
import * as tracking from '../src/tracking';
import { act, cleanup, render } from './helpers/reactHarness';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;
const canHydrateInParts =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';
type ClientEntry = typeof import('react-dom/client');
type AsyncAct = (work: () => Promise<void> | void) => Promise<void>;

/** A promise that never settles: a render that reads it is never committed. */
const NEVER = new Promise<never>(() => {});

function WaitsForever(): null {
  throw NEVER;
}

interface Task {
  title: string;
}

/** A row with local state, so that a row React mounts again shows `0` again. */
function TaskRow({ title }: { title: string }) {
  const [clicks, setClicks] = React.useState(0);
  return (
    <li>
      <button onClick={() => setClicks((count) => count + 1)}>{title}</button>
      <span>{clicks}</span>
    </li>
  );
}

function readRows(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('li')).map(
    (item) =>
      `${item.querySelector('button')?.textContent}:${item.querySelector('span')?.textContent}`,
  );
}

describe('<Satellite.Each> over a Map, and the rules React keeps for every list', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('a render React does not commit changes nothing on screen', () => {
    it('gives back the rows on screen after a render for another Map that was never committed', () => {
      // (Made as `storeFor` makes them for the list's component, render by render)
      const today = getPodNode(pod(new Map([['t1', { title: 'Write report' }]])));
      const archive = getPodNode(pod(new Map([['t2', { title: 'Old task' }]])));
      const onScreen = storeFor(undefined, EntryRows, today, undefined, undefined);
      const unsubscribe = onScreen.subscribeStore(() => {});
      onScreen.commitEffect();
      // A hidden <Activity> destroys the subscription and keeps the committed rows
      unsubscribe();
      const preview = storeFor(onScreen, EntryRows, archive, undefined, undefined);
      const back = storeFor(preview, EntryRows, today, undefined, undefined);

      expect(back).toBe(onScreen);
    });

    // (React 16.8 and 17 have no transitions: every render there is committed at once)
    it.runIf(canHydrateInParts)(
      'keeps the rows on screen, and their state, while a transition to another Map waits',
      () => {
        const today$ = pod(new Map([['t1', { title: 'Write report' }]]));
        const archive$ = pod(new Map([['t2', { title: 'Old task' }]]));
        const page = (tasks$: Pod<Map<string, Task>>, waits: boolean) => (
          <>
            <ul>
              <Satellite.Each pod={tasks$}>
                {(task$) => <TaskRow title={task$.title.get()} />}
              </Satellite.Each>
            </ul>
            {waits ? <WaitsForever /> : null}
          </>
        );
        const screen = render(page(today$, false));
        act(() => (screen.container.querySelector('button') as HTMLButtonElement).click());

        act(() => React.startTransition(() => screen.rerender(page(archive$, true))));
        expect(readRows(screen.container)).toEqual(['Write report:1']);

        act(() => today$.get('t1').title.set('Write the report'));
        expect(readRows(screen.container)).toEqual(['Write the report:1']);
      },
    );

    it.skipIf(Activity === undefined)(
      'keeps its rows, and their state, when a hidden list comes back after a render that was never committed',
      () => {
        const ActivityBoundary = Activity!;
        const today$ = pod(new Map([['t1', { title: 'Write report' }]]));
        const archive$ = pod(new Map([['t2', { title: 'Old task' }]]));
        const page = (
          tasks$: Pod<Map<string, Task>>,
          mode: 'hidden' | 'visible',
          waits: boolean,
        ) => (
          <>
            <ActivityBoundary mode={mode}>
              <ul>
                <Satellite.Each pod={tasks$}>
                  {(task$) => <TaskRow title={task$.title.get()} />}
                </Satellite.Each>
              </ul>
            </ActivityBoundary>
            {waits ? <WaitsForever /> : null}
          </>
        );
        const screen = render(page(today$, 'visible', false));
        act(() => (screen.container.querySelector('button') as HTMLButtonElement).click());

        screen.rerender(page(today$, 'hidden', false));
        act(() => today$.set('t3', { title: 'Plan week' }));
        act(() => React.startTransition(() => screen.rerender(page(archive$, 'visible', true))));
        screen.rerender(page(today$, 'visible', false));

        expect(readRows(screen.container)).toEqual(['Write report:1', 'Plan week:0']);
      },
    );

    it.skipIf(Activity === undefined)(
      'shows, once a hidden list is shown again, what changed in an entry while it was hidden',
      () => {
        const ActivityBoundary = Activity!;
        const today$ = pod(new Map([['t1', { title: 'Write report' }]]));
        // (One render function for every render: a new one would build every row anew)
        const renderTask = (task$: Pod<Task>) => <TaskRow title={task$.title.get()} />;
        const page = (mode: 'hidden' | 'visible') => (
          <ActivityBoundary mode={mode}>
            <ul>
              <Satellite.Each pod={today$}>{renderTask}</Satellite.Each>
            </ul>
          </ActivityBoundary>
        );
        const screen = render(page('visible'));
        act(() => (screen.container.querySelector('button') as HTMLButtonElement).click());

        screen.rerender(page('hidden'));
        // (While hidden, the list holds no subscription: what changed is found when it is back)
        act(() => today$.get('t1').title.set('Write the report'));
        screen.rerender(page('visible'));

        expect(readRows(screen.container)).toEqual(['Write the report:1']);
      },
    );
  });

  it('shows every change under <StrictMode>', () => {
    const tasks$ = pod(new Map([['t1', { title: 'Write report' }]]));
    const screen = render(
      <StrictMode>
        <ul>
          <Satellite.Each pod={tasks$}>
            {(task$) => <TaskRow title={task$.title.get()} />}
          </Satellite.Each>
        </ul>
      </StrictMode>,
    );

    act(() => tasks$.get('t1').title.set('Write the report'));
    act(() => tasks$.set('t2', { title: 'Plan week' }));
    act(() => tasks$.delete('t1'));

    expect(readRows(screen.container)).toEqual(['Plan week:0']);
  });

  it('makes a string of the rows on a server render', () => {
    const tasks$ = pod(
      new Map([
        ['t1', { title: 'Write report' }],
        ['t2', { title: 'Plan week' }],
      ]),
    );

    const html = renderToString(
      <ul>
        <Satellite.Each pod={tasks$}>
          {(task$, id) => <li>{`${id}:${task$.title.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );

    // (React 16.8 and 17 mark the root element of a string render)
    expect(html.replace(' data-reactroot=""', '')).toBe(
      '<ul><li>t1:Write report</li><li>t2:Plan week</li></ul>',
    );
  });

  describe('hydration', () => {
    afterEach(() => {
      startHydration();
      document.body.innerHTML = '';
    });

    async function hydrateList(tasks$: Pod<Map<string, Task>>) {
      const clientEntry = 'react-dom/client';
      const { hydrateRoot } = (await import(/* @vite-ignore */ clientEntry)) as ClientEntry;
      const asyncAct = (React as unknown as { act: AsyncAct }).act;
      const List = (): ReactElement => (
        <ul>
          <Satellite.Each pod={tasks$}>{(task$) => <li>{task$.title.get()}</li>}</Satellite.Each>
        </ul>
      );
      const container = document.createElement('main');
      document.body.append(container);
      container.innerHTML = renderToString(<List />);
      startHydration();
      const recoverableErrors: unknown[] = [];
      let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      await asyncAct(() => {
        root = hydrateRoot(container, <List />, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });
      return {
        container,
        recoverableErrors,
        act: asyncAct,
        unmount: async () => {
          await asyncAct(() => root?.unmount());
          await Promise.resolve();
        },
      };
    }

    it.runIf(canHydrateInParts)(
      'hydrates the HTML of the rows and shows the changes after',
      async () => {
        const tasks$ = pod(new Map([['t1', { title: 'Write report' }]]));
        const page = await hydrateList(tasks$);

        await page.act(() => {
          tasks$.set('t2', { title: 'Plan week' });
        });

        expect(page.recoverableErrors).toEqual([]);
        expect(page.container.innerHTML).toBe('<ul><li>Write report</li><li>Plan week</li></ul>');
        await page.unmount();
      },
    );

    it.runIf(canHydrateInParts)(
      'counts as a hydrated component: the record of the state is held while the list is on screen, and weakly after',
      async () => {
        const tasks$ = pod(new Map([['t1', { title: 'Write report' }]]));
        const page = await hydrateList(tasks$);
        await page.act(() => tasks$.get('t1').title.set('Write the report'));
        await Promise.resolve();
        expect(tracking.stateRecord).not.toBeInstanceOf(WeakRef);

        await page.unmount();

        expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
      },
    );
  });
});
