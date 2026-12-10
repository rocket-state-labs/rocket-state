import React, {
  StrictMode,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import type { ComputedPodNode } from '../src/computed';
import { getPodNode } from '../src/handle';
import { Satellite, startHydration, usePod, useSyncedPod } from '../src/react';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;
const hasTransitions =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';

/** A promise that never settles: a render that reads it is never committed. */
const NEVER = new Promise<never>(() => {});

function WaitsForever(): null {
  throw NEVER;
}

interface Crew {
  name: string;
  isOnDuty: boolean;
}

/** A fresh roster for every test: who is on duty is what the computed `Map` shows. */
function createRoster() {
  const roster$ = pod(
    new Map<string, Crew>([
      ['a', { name: 'Ada', isOnDuty: true }],
      ['b', { name: 'Grace', isOnDuty: true }],
      ['c', { name: 'Hedy', isOnDuty: true }],
      ['d', { name: 'Katherine', isOnDuty: false }],
    ]),
  );
  const onDuty$ = pod(() => new Map([...roster$.get()].filter(([, member]) => member.isOnDuty)));
  return { roster$, onDuty$ };
}

function readTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

/** Renders `onDuty$` with one `<li>` per entry and counts the renders of each row and of the parent. */
function renderOnDuty(onDuty$: ReadonlyPod<Map<string, Crew>>) {
  const rowRenders: string[] = [];
  const rowPods: Array<ReadonlyPod<Crew>> = [];
  let parentRenders = 0;
  function Parent() {
    parentRenders += 1;
    return (
      <ul>
        <Satellite.Each pod={onDuty$}>
          {(member$, key) => {
            rowRenders.push(key);
            rowPods.push(member$);
            return <li>{`${key}=${member$.name.get()}`}</li>;
          }}
        </Satellite.Each>
      </ul>
    );
  }
  const screen = render(<Parent />);
  rowRenders.length = 0;
  return { ...screen, rowRenders, rowPods, readParentRenders: () => parentRenders };
}

/** A row with local state: a row React mounts again shows `0` again. */
function Counter({ label }: { label: string }) {
  const [clicks, setClicks] = useState(0);
  return (
    <li>
      <button onClick={() => setClicks((count) => count + 1)}>{label}</button>
      <span>{clicks}</span>
    </li>
  );
}

function readClicks(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('li')).map(
    (item) =>
      `${item.querySelector('button')?.textContent}:${item.querySelector('span')?.textContent}`,
  );
}

function clickRow(container: HTMLElement, position: number): void {
  act(() => (container.querySelectorAll('button')[position] as HTMLButtonElement).click());
}

describe('<Satellite.Each> over a computed pod that holds a Map', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('what it shows', () => {
    it('renders one row per entry, in the computed Map’s order', () => {
      const { onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy']);
    });

    it('gives each row the pod computed$.get(key), the same pod the app reaches', () => {
      const { onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      expect(screen.rowPods).toEqual([onDuty$.get('a'), onDuty$.get('b'), onDuty$.get('c')]);
      expect(screen.rowPods[1]).toBe(onDuty$.get('b'));
    });

    it('gives its rows pods that have nothing to write with', () => {
      const { onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      expect((screen.rowPods[0] as unknown as { set?: unknown }).set).toBeUndefined();
    });

    it('gives a row of every falsy value', () => {
      const values$ = pod(
        () =>
          new Map<string, unknown>([
            ['zero', 0],
            ['empty', ''],
            ['no', false],
            ['none', null],
            ['missing', undefined],
            ['nan', Number.NaN],
          ]),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={values$}>
            {(value$, key) => <li>{`${key}:${String(value$.get())}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      expect(readTexts(container)).toEqual([
        'zero:0',
        'empty:',
        'no:false',
        'none:null',
        'missing:undefined',
        'nan:NaN',
      ]);
    });

    it('gives every object key a row of its own', () => {
      const ada = { id: 1 };
      const grace = { id: 2 };
      const names$ = pod(
        () =>
          new Map([
            [ada, 'Ada'],
            [grace, 'Grace'],
          ]),
      );
      const keys: unknown[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={names$}>
            {(name$, key) => {
              keys.push(key);
              return <li>{name$.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      expect(readTexts(container)).toEqual(['Ada', 'Grace']);
      expect(keys).toEqual([ada, grace]);
    });
  });

  describe('who renders', () => {
    it('renders only the row whose entry is another value, and never the parent', () => {
      const { roster$, onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      act(() => roster$.get('b').name.set('Grace Hopper'));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace Hopper', 'c=Hedy']);
      expect(screen.rowRenders).toEqual(['b']);
      expect(screen.readParentRenders()).toBe(1);
    });

    it('renders no row when the computed Map is worked out again to the same entries', () => {
      const { roster$, onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      // (Off duty, and not shown: the computed Map is a new one with the same entries)
      act(() => roster$.get('d').name.set('Katherine Johnson'));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy']);
      expect(screen.rowRenders).toEqual([]);
    });

    it('renders only the new row when a key arrives', () => {
      const { roster$, onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      act(() => roster$.get('d').isOnDuty.set(true));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'b=Grace', 'c=Hedy', 'd=Katherine']);
      expect(screen.rowRenders).toEqual(['d']);
      expect(screen.readParentRenders()).toBe(1);
    });

    it('takes a row away when its key leaves, and renders no other', () => {
      const { roster$, onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);

      act(() => roster$.get('b').isOnDuty.set(false));

      expect(readTexts(screen.container)).toEqual(['a=Ada', 'c=Hedy']);
      expect(screen.rowRenders).toEqual([]);
    });

    it('follows a new order by moving rows, which render not at all', () => {
      const { roster$, onDuty$ } = createRoster();
      const screen = renderOnDuty(onDuty$);
      const itemsBefore = Array.from(screen.container.querySelectorAll('li'));

      act(() => roster$.set(new Map([...roster$.get()].reverse())));

      const itemsAfter = Array.from(screen.container.querySelectorAll('li'));
      expect(readTexts(screen.container)).toEqual(['c=Hedy', 'b=Grace', 'a=Ada']);
      expect(itemsAfter).toEqual([itemsBefore[2], itemsBefore[1], itemsBefore[0]]);
      expect(screen.rowRenders).toEqual([]);
    });

    it('renders only the changed row of a long computed Map', () => {
      const source$ = pod(
        new Map(Array.from({ length: 600 }, (_value, index) => [`k${index}`, `crew ${index}`])),
      );
      const copy$ = pod(() => new Map(source$.get()));
      const rowRenders: string[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={copy$}>
            {(name$, key) => {
              rowRenders.push(key);
              return <li>{name$.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      rowRenders.length = 0;

      act(() => source$.set('k300', 'Ada'));

      expect(readTexts(container)[300]).toBe('Ada');
      expect(rowRenders).toEqual(['k300']);
    });
  });

  it('keeps a row’s state for as long as its key stays, whatever else comes and goes', () => {
    const { roster$, onDuty$ } = createRoster();
    const { container } = render(
      <ul>
        <Satellite.Each pod={onDuty$}>{(_member$, key) => <Counter label={key} />}</Satellite.Each>
      </ul>,
    );
    clickRow(container, 1);

    act(() => roster$.get('a').isOnDuty.set(false));
    act(() => roster$.get('d').isOnDuty.set(true));
    act(() => roster$.get('b').name.set('Grace Hopper'));
    act(() => roster$.set(new Map([...roster$.get()].reverse())));

    expect(readClicks(container)).toEqual(['d:0', 'c:0', 'b:1']);
  });

  describe('a row that reads a pod outside its entry', () => {
    it('is woken by another pod', () => {
      const { onDuty$ } = createRoster();
      const suffix$ = pod('!');
      const { container } = render(
        <ul>
          <Satellite.Each pod={onDuty$}>
            {(member$) => <li>{member$.name.get() + suffix$.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => suffix$.set('?'));

      expect(readTexts(container)).toEqual(['Ada?', 'Grace?', 'Hedy?']);
    });

    it('is woken by the computed Map’s size', () => {
      const { roster$, onDuty$ } = createRoster();
      const { container } = render(
        <ul>
          <Satellite.Each pod={onDuty$}>
            {(member$) => <li>{`${member$.name.get()} of ${onDuty$.size}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => roster$.get('c').isOnDuty.set(false));

      expect(readTexts(container)).toEqual(['Ada of 2', 'Grace of 2']);
    });
  });

  describe('a computed pod that fails', () => {
    it('is met by the nearest error boundary as the list first renders', () => {
      const broken$ = pod((): Map<string, string> => {
        throw new Error('the roster is unreachable');
      });
      let container: HTMLElement | undefined;

      silenceErrorReports(() => {
        container = render(
          <ErrorBoundary>
            <Satellite.Each pod={broken$}>{(name$) => name$.get()}</Satellite.Each>
          </ErrorBoundary>,
        ).container;
      });

      expect(container?.textContent).toBe('Caught: the roster is unreachable');
    });

    it('is met by the nearest error boundary when it fails later', () => {
      const isReachable$ = pod(true);
      const names$ = pod(() => {
        if (!isReachable$.get()) {
          throw new Error('the roster is unreachable');
        }
        return new Map([['a', 'Ada']]);
      });
      const { container } = render(
        <ErrorBoundary>
          <Satellite.Each pod={names$}>{(name$) => name$.get()}</Satellite.Each>
        </ErrorBoundary>,
      );

      silenceErrorReports(() => act(() => isReachable$.set(false)));

      expect(container.textContent).toBe('Caught: the roster is unreachable');
    });
  });

  it('shows an entry that arrived between its first render and its subscription', () => {
    const roster$ = pod(new Map<string, string>());
    const copy$ = pod(() => new Map(roster$.get()));
    function Writer(): null {
      useLayoutEffect(() => {
        roster$.set('a', 'Ada');
      }, []);
      return null;
    }
    const { container } = render(
      <ul>
        <Satellite.Each pod={copy$}>{(name$) => <li>{name$.get()}</li>}</Satellite.Each>
        <Writer />
      </ul>,
    );

    expect(readTexts(container)).toEqual(['Ada']);
  });

  it('meets in the nearest error boundary a failure that came between its first render and its subscription', () => {
    const isReachable$ = pod(true);
    const names$ = pod(() => {
      if (!isReachable$.get()) {
        throw new Error('the roster is unreachable');
      }
      return new Map([['a', 'Ada']]);
    });
    function Breaker(): null {
      useLayoutEffect(() => {
        isReachable$.set(false);
      }, []);
      return null;
    }
    let container: HTMLElement | undefined;

    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Satellite.Each pod={names$}>{(name$) => name$.get()}</Satellite.Each>
          <Breaker />
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe('Caught: the roster is unreachable');
  });

  it('lists a computed pod that holds null at first, and its rows once it holds a Map', () => {
    const roster$ = pod<Map<string, string> | null>(null);
    const copy$ = pod(() => {
      const roster = roster$.get();
      return roster === null ? null : new Map(roster);
    });
    const { container } = render(
      <ul>
        <Satellite.Each pod={copy$}>{(name$) => <li>{name$.get()}</li>}</Satellite.Each>
      </ul>,
    );
    expect(readTexts(container)).toEqual([]);

    act(() => roster$.set(new Map([['a', 'Ada']])));

    expect(readTexts(container)).toEqual(['Ada']);
  });

  it('hands a computed pod that comes to hold a list over to the list’s rows', () => {
    const isList$ = pod(false);
    const names$ = pod((): Map<string, string> | string[] =>
      isList$.get() ? ['Grace'] : new Map([['a', 'Ada']]),
    );
    const { container } = render(
      <ul>
        <Satellite.Each pod={names$ as unknown as ReadonlyPod<Map<string, string>>}>
          {(name$) => <li>{name$.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => isList$.set(true));

    expect(readTexts(container)).toEqual(['Grace']);
  });

  describe('React’s rules', () => {
    it('shows the rows of a synchronized write in the layout effect of that commit', () => {
      const rowsInLayout: Array<Array<string | null>> = [];
      let approve: () => void = () => {};
      function Owner({ names }: { names: Map<string, string> }): ReactElement {
        'use no memo';
        const host = useRef<HTMLUListElement>(null);
        const synced$ = useSyncedPod(names);
        const shown$ = usePod(() => new Map(synced$.get()));
        useLayoutEffect(() => {
          rowsInLayout.push(readTexts(host.current as unknown as HTMLElement));
        }, [names]);
        return (
          <ul ref={host}>
            <Satellite.Each pod={shown$}>{renderName}</Satellite.Each>
          </ul>
        );
      }
      const renderName = (name$: ReadonlyPod<string>) => <li>{name$.get()}</li>;
      function App(): ReactElement {
        const [names, setNames] = useState(new Map([['a', 'Ada']]));
        approve = () => setNames(new Map([['a', 'Ada Lovelace']]));
        return <Owner names={names} />;
      }
      render(<App />);

      act(() => approve());

      expect(rowsInLayout).toEqual([['Ada'], ['Ada Lovelace']]);
    });

    it.runIf(hasTransitions)(
      'changes nothing on screen, and wakes nobody, for a render React never commits',
      () => {
        const listenerCalls: unknown[] = [];
        const shownPods: Array<ReadonlyPod<Map<string, string>>> = [];
        function Owner({ names, waits }: { names: Map<string, string>; waits: boolean }) {
          'use no memo';
          const synced$ = useSyncedPod(names);
          const shown$ = usePod(() => new Map(synced$.get()));
          shownPods.push(shown$);
          return (
            <>
              <ul>
                <Satellite.Each pod={shown$}>{(name$) => <li>{name$.get()}</li>}</Satellite.Each>
              </ul>
              {waits ? <WaitsForever /> : null}
            </>
          );
        }
        const screen = render(<Owner names={new Map([['a', 'Ada']])} waits={false} />);
        (shownPods[0] as ReadonlyPod<Map<string, string>>)
          .get('a')
          .onChange((value) => listenerCalls.push(value));

        act(() =>
          React.startTransition(() =>
            screen.rerender(<Owner names={new Map([['a', 'Ada Lovelace']])} waits={true} />),
          ),
        );

        expect(readTexts(screen.container)).toEqual(['Ada']);
        expect(listenerCalls).toEqual([]);
      },
    );

    it('shows every change under <StrictMode>', () => {
      const { roster$, onDuty$ } = createRoster();
      const { container } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={onDuty$}>
              {(member$) => <li>{member$.name.get()}</li>}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );

      act(() => roster$.get('a').name.set('Ada Lovelace'));
      act(() => roster$.get('d').isOnDuty.set(true));
      act(() => roster$.get('b').isOnDuty.set(false));

      expect(readTexts(container)).toEqual(['Ada Lovelace', 'Hedy', 'Katherine']);
    });

    it.skipIf(Activity === undefined)(
      'shows, once a hidden list is shown again, what changed while it was hidden, and keeps its rows’ state',
      () => {
        const ActivityBoundary = Activity!;
        const { roster$, onDuty$ } = createRoster();
        const renderMember = (member$: ReadonlyPod<Crew>) => <Counter label={member$.name.get()} />;
        const page = (mode: 'hidden' | 'visible') => (
          <ActivityBoundary mode={mode}>
            <ul>
              <Satellite.Each pod={onDuty$}>{renderMember}</Satellite.Each>
            </ul>
          </ActivityBoundary>
        );
        const screen = render(page('visible'));
        clickRow(screen.container, 0);

        screen.rerender(page('hidden'));
        act(() => roster$.get('a').name.set('Ada Lovelace'));
        act(() => roster$.get('c').isOnDuty.set(false));
        screen.rerender(page('visible'));

        expect(readClicks(screen.container)).toEqual(['Ada Lovelace:1', 'Grace:0']);
      },
    );

    it.runIf(hasTransitions)(
      'hydrates the HTML of the rows and shows the changes after',
      async () => {
        const { roster$, onDuty$ } = createRoster();
        const clientEntry = 'react-dom/client';
        const { hydrateRoot } = (await import(
          /* @vite-ignore */ clientEntry
        )) as typeof import('react-dom/client');
        const asyncAct = (React as unknown as { act: (work: () => void) => Promise<void> }).act;
        const List = (): ReactElement => (
          <ul>
            <Satellite.Each pod={onDuty$}>
              {(member$) => <li>{member$.name.get()}</li>}
            </Satellite.Each>
          </ul>
        );
        const container = document.createElement('main');
        document.body.append(container);
        container.innerHTML = renderToString(<List />);
        startHydration();
        const recoverableErrors: unknown[] = [];
        let root: ReturnType<typeof hydrateRoot> | undefined;
        await asyncAct(() => {
          root = hydrateRoot(container, <List />, {
            onRecoverableError: (error) => recoverableErrors.push(error),
          });
        });

        await asyncAct(() => roster$.get('d').isOnDuty.set(true));

        expect(recoverableErrors).toEqual([]);
        expect(container.innerHTML).toBe(
          '<ul><li>Ada</li><li>Grace</li><li>Hedy</li><li>Katherine</li></ul>',
        );
        await asyncAct(() => root?.unmount());
        container.remove();
        startHydration();
      },
    );

    it('makes a string of the rows on a server render', () => {
      const { onDuty$ } = createRoster();

      const html = renderToString(
        <ul>
          <Satellite.Each pod={onDuty$}>
            {(member$, key) => <li>{`${key}:${member$.name.get()}`}</li>}
          </Satellite.Each>
        </ul>,
      );

      // (React 16.8 and 17 mark the root element of a string render)
      expect(html.replace(' data-reactroot=""', '')).toBe(
        '<ul><li>a:Ada</li><li>b:Grace</li><li>c:Hedy</li></ul>',
      );
    });
  });

  describe('what it holds on to', () => {
    it('lets go of the computed Map and its sources once the list is unmounted', () => {
      const { roster$, onDuty$ } = createRoster();
      const { unmount } = render(
        <ul>
          <Satellite.Each pod={onDuty$}>
            {(member$) => <li>{member$.name.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      expect(countSubscribers(roster$)).toBe(1);

      unmount();

      expect(countSubscribers(roster$)).toBe(0);
      expect(countSubscribers(onDuty$)).toBe(0);
      expect((getPodNode(onDuty$) as ComputedPodNode<unknown>).isSubscribed).toBe(false);
    });

    it('is attached to the computed Map alone, not to the pods of its entries', () => {
      const { onDuty$ } = createRoster();
      render(
        <ul>
          <Satellite.Each pod={onDuty$}>
            {(member$) => <li>{member$.name.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      expect(countSubscribers(onDuty$)).toBe(1);
      expect(countSubscribers(onDuty$.get('a'))).toBe(0);
    });
  });
});

describe('<Satellite.Each> over a computed pod that holds a Set', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  function createTags() {
    const tags$ = pod(new Set(['red', 'blue', 'green']));
    const shown$ = pod(() => new Set([...tags$.get()].filter((tag) => tag !== 'hidden')));
    return { tags$, shown$ };
  }

  it('renders one row per member, given a read-only pod of the member and the member', () => {
    const { shown$ } = createTags();
    const members: string[] = [];
    const pods: Array<ReadonlyPod<string>> = [];
    const { container } = render(
      <ul>
        <Satellite.Each pod={shown$}>
          {(tag$, tag) => {
            members.push(tag);
            pods.push(tag$);
            return <li>{tag$.get()}</li>;
          }}
        </Satellite.Each>
      </ul>,
    );

    expect(readTexts(container)).toEqual(['red', 'blue', 'green']);
    expect(members).toEqual(['red', 'blue', 'green']);
    expect((pods[0] as unknown as { set?: unknown }).set).toBeUndefined();
  });

  it('adds and takes away rows as the computed Set changes, and keeps the others’ state', () => {
    const { tags$, shown$ } = createTags();
    const { container } = render(
      <ul>
        <Satellite.Each pod={shown$}>{(_tag$, tag) => <Counter label={tag} />}</Satellite.Each>
      </ul>,
    );
    clickRow(container, 2);

    act(() => tags$.delete('red'));
    act(() => tags$.add('hidden'));
    act(() => tags$.add('yellow'));

    expect(readClicks(container)).toEqual(['blue:0', 'green:1', 'yellow:0']);
  });

  it('renders no row when the computed Set is worked out again to the same members', () => {
    const { tags$, shown$ } = createTags();
    const rowRenders: string[] = [];
    render(
      <ul>
        <Satellite.Each pod={shown$}>
          {(tag$, tag) => {
            rowRenders.push(tag);
            return <li>{tag$.get()}</li>;
          }}
        </Satellite.Each>
      </ul>,
    );
    rowRenders.length = 0;

    act(() => tags$.add('hidden'));

    expect(rowRenders).toEqual([]);
  });
});
