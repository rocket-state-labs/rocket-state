import React, { Suspense, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod, type ReadonlyPod } from '../src';
import { Satellite, usePod, usePodValue, useSyncedPod } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

interface Ticket {
  id: string;
  title: string;
}

/** Shows what is on screen of one ticket: its title, next to a field a user may type into. */
function TicketRow({ ticket$ }: { ticket$: ReadonlyPod<Ticket> }): ReactElement {
  const ticket = ticket$.get();
  return (
    <p data-id={ticket.id}>
      {ticket.title}
      <input aria-label={ticket.id} defaultValue={ticket.title} />
    </p>
  );
}

const keyOf = (ticket: Ticket) => ticket.id;
const ids = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('p')).map((row) => row.dataset.id);

describe('<Satellite.Each> while a render that switches it to another list waits', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  /**
   * A workspace whose list is shown by `<Satellite.Each>`. Opening the preview, in a
   * transition, renders the list of another workspace (or the same list keyed another
   * way) and then suspends: React keeps the list on screen and never commits that render.
   */
  function renderWorkspace(previewOf: 'another list' | 'the same list unkeyed', isKeyed = true) {
    const active$ = pod<Ticket[]>([{ id: 'a1', title: 'Open ticket' }]);
    const proposed$ = pod<Ticket[]>([{ id: 'b1', title: 'Proposed board' }]);
    let setScreen: (screen: 'live' | 'preview') => void = () => {};
    function Barrier({ screen }: { screen: string }): null {
      if (screen === 'preview') {
        throw NEVER_READY;
      }
      return null;
    }
    function App(): ReactElement {
      const [screen, setState] = useState<'live' | 'preview'>('live');
      setScreen = setState;
      const isPreview = screen === 'preview';
      const list$ = isPreview && previewOf === 'another list' ? proposed$ : active$;
      const isKeyedNow = isKeyed && !(isPreview && previewOf === 'the same list unkeyed');
      return (
        <Suspense fallback={<span>loading</span>}>
          <Satellite.Each pod={list$} keyExtractor={isKeyedNow ? keyOf : undefined}>
            {(ticket$) => <TicketRow ticket$={ticket$} />}
          </Satellite.Each>
          <Barrier screen={screen} />
        </Suspense>
      );
    }
    const result = render(<App />);
    return {
      ...result,
      active$,
      openPreview: () => act(() => startTransition?.(() => setScreen('preview'))),
      keepWorkspace: () => act(() => setScreen('live')),
    };
  }

  itWithTransitions('shows an item added to the list on screen, keyed', () => {
    const { container, active$, openPreview } = renderWorkspace('another list');
    openPreview();

    act(() => active$.push({ id: 'a2', title: 'New live ticket' }));

    expect(ids(container)).toEqual(['a1', 'a2']);
  });

  itWithTransitions('shows an item added to the list on screen, unkeyed', () => {
    const { container, active$, openPreview } = renderWorkspace('another list', false);
    openPreview();

    act(() => active$.push({ id: 'a2', title: 'New live ticket' }));

    expect(ids(container)).toEqual(['a1', 'a2']);
  });

  itWithTransitions(
    'shows an item replaced in the list on screen, while the wait unkeys it',
    () => {
      const { container, active$, openPreview } = renderWorkspace('the same list unkeyed');
      openPreview();

      act(() => active$[0].set({ id: 'a3', title: 'Replacement ticket' }));

      expect(ids(container)).toEqual(['a3']);
    },
  );

  itWithTransitions(
    'keeps the rows on screen, and what was typed into them, when the wait is given up',
    () => {
      const { container, active$, openPreview, keepWorkspace } = renderWorkspace('another list');
      const input = container.querySelector('input') as HTMLInputElement;
      input.value = 'Typed in active workspace';
      openPreview();
      act(() => active$.push({ id: 'a2', title: 'New live ticket' }));

      keepWorkspace();
      act(() => active$.push({ id: 'a3', title: 'Later ticket' }));

      expect(ids(container)).toEqual(['a1', 'a2', 'a3']);
      expect(container.querySelector('input')).toBe(input);
      expect(input.value).toBe('Typed in active workspace');
    },
  );

  itWithTransitions('follows the other list once that render is committed', () => {
    const active$ = pod<Ticket[]>([{ id: 'a1', title: 'Open ticket' }]);
    const proposed$ = pod<Ticket[]>([{ id: 'b1', title: 'Proposed board' }]);
    const { container, rerender } = render(
      <Satellite.Each pod={active$} keyExtractor={keyOf}>
        {(ticket$) => <TicketRow ticket$={ticket$} />}
      </Satellite.Each>,
    );

    rerender(
      <Satellite.Each pod={proposed$} keyExtractor={keyOf}>
        {(ticket$) => <TicketRow ticket$={ticket$} />}
      </Satellite.Each>,
    );
    act(() => proposed$.push({ id: 'b2', title: 'Second board' }));
    act(() => active$.push({ id: 'a2', title: 'Not shown' }));

    expect(ids(container)).toEqual(['b1', 'b2']);
    expect(countSubscribers(active$)).toBe(0);
  });
});

describe('<Satellite.Each> over a computed list in the commit of a synchronized write', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  const before: Ticket[] = [{ id: 'first', title: 'Original ticket' }];
  const after: Ticket[] = [{ id: 'replacement', title: 'Approved ticket' }];

  /** The owner of the list looks at its rows in its own layout effect, as an app that moves the focus does. */
  function renderOwner(
    Sidebar?: (props: { tickets$: ReadonlyPod<Ticket[]> }) => ReactElement,
    showsSyncedPod = false,
  ) {
    const rowsInLayout: Array<Array<string | undefined>> = [];
    let approve: () => void = () => {};
    function Owner({ tickets }: { tickets: Ticket[] }): ReactElement {
      // Rendered as written: the React Compiler would hand React the list's element
      // of the render before, and the list would not render in this commit at all
      // (a list of the synchronized pod itself then misses it as well)
      'use no memo';
      const host = useRef<HTMLElement>(null);
      const synced$ = useSyncedPod(tickets);
      const open$ = usePod(() => synced$.get().filter((ticket) => ticket.id !== 'archived'));
      useLayoutEffect(() => {
        rowsInLayout.push(ids(host.current as HTMLElement));
      }, [tickets]);
      return (
        <section ref={host}>
          <Satellite.Each pod={showsSyncedPod ? synced$ : open$} keyExtractor={keyOf}>
            {(ticket$) => <TicketRow ticket$={ticket$} />}
          </Satellite.Each>
          {Sidebar === undefined ? null : <Sidebar tickets$={open$} />}
        </section>
      );
    }
    function App(): ReactElement {
      const [tickets, setTickets] = useState(before);
      approve = () => setTickets(after);
      return <Owner tickets={tickets} />;
    }
    const result = render(<App />);
    return { ...result, rowsInLayout, approve: () => act(() => approve()) };
  }

  it('has the new rows on screen in the layout effect of that commit', () => {
    const { rowsInLayout, approve } = renderOwner();

    approve();

    expect(rowsInLayout).toEqual([['first'], ['replacement']]);
  });

  it('has them there as a list of the synchronized pod itself has', () => {
    const { rowsInLayout, approve } = renderOwner(undefined, true);

    approve();

    expect(rowsInLayout).toEqual([['first'], ['replacement']]);
  });

  it('brings a second list of the same computed list up to date', () => {
    function Sidebar({ tickets$ }: { tickets$: ReadonlyPod<Ticket[]> }): ReactElement {
      return (
        <aside>
          <Satellite.Each pod={tickets$} keyExtractor={keyOf}>
            {(ticket$) => <b>{ticket$.id.get()}</b>}
          </Satellite.Each>
        </aside>
      );
    }
    const { container, approve } = renderOwner(Sidebar);

    approve();

    expect(container.querySelector('aside')?.textContent).toBe('replacement');
  });
});

describe('a row pod of a computed list, held where the list is not', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  /**
   * A list of the open tickets, a toggle that hides it, and an editor of the ticket
   * that was opened from it: the editor holds the row pod the list gave it.
   */
  function renderDesk() {
    const tickets$ = pod<Ticket[]>([
      { id: 'a', title: 'Working copy' },
      { id: 'b', title: 'Other ticket' },
    ]);
    const open$ = pod(() => tickets$.get().filter((ticket) => ticket.id !== 'archived'));
    const heard: string[] = [];
    let opened: ReadonlyPod<Ticket> | undefined;
    let setShowsList: (showsList: boolean) => void = () => {};
    let setEditorShown: (isShown: boolean) => void = () => {};
    function Editor({ ticket$ }: { ticket$: ReadonlyPod<Ticket> }): ReactElement {
      const title = usePodValue(ticket$.title);
      React.useEffect(() => {
        const [stop] = ticket$.title.onChange((next) => heard.push(next));
        return stop;
      }, [ticket$]);
      return <output>{title}</output>;
    }
    function App(): ReactElement {
      const [showsList, setShows] = useState(true);
      const [isEditorShown, setShown] = useState(true);
      setShowsList = setShows;
      setEditorShown = setShown;
      return (
        <>
          {showsList ? (
            <nav>
              <Satellite.Each pod={open$} keyExtractor={keyOf}>
                {(ticket$) => {
                  opened ??= ticket$;
                  return <i>{ticket$.id.get()}</i>;
                }}
              </Satellite.Each>
            </nav>
          ) : null}
          {isEditorShown && opened !== undefined ? <Editor ticket$={opened} /> : null}
        </>
      );
    }
    const result = render(<App />);
    // The editor opens for the row the list rendered first
    act(() => setEditorShown(false));
    act(() => setEditorShown(true));
    return {
      ...result,
      tickets$,
      open$,
      heard,
      opened: () => opened as ReadonlyPod<Ticket>,
      hideList: () => act(() => setShowsList(false)),
      closeEditor: () => act(() => setEditorShown(false)),
      editorTitle: () => result.container.querySelector('output')?.textContent,
    };
  }

  it('goes on giving its editor every change once the list is hidden', () => {
    const desk = renderDesk();
    desk.hideList();

    act(() => desk.tickets$[0].title.set('Offline revision 1'));
    expect(desk.editorTitle()).toBe('Offline revision 1');
    act(() => desk.tickets$[0].title.set('Offline revision 2'));

    expect(desk.editorTitle()).toBe('Offline revision 2');
    expect(desk.opened().title.peek()).toBe('Offline revision 2');
    expect(desk.heard).toEqual(['Offline revision 1', 'Offline revision 2']);
  });

  it('lets go of the computed list at its next change once nobody follows the row either', () => {
    const desk = renderDesk();
    desk.hideList();
    desk.closeEditor();

    act(() => desk.tickets$[0].title.set('Unseen revision'));

    expect(countSubscribers(desk.open$)).toBe(0);
    expect(countSubscribers(desk.tickets$)).toBe(0);
  });

  it('lets go of the computed list at once when the list leaves and nobody follows a row', () => {
    const desk = renderDesk();
    desk.closeEditor();

    desk.hideList();

    expect(countSubscribers(desk.open$)).toBe(0);
  });
});

describe('<Satellite.Each> over a list with empty slots', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  /** A page of results of which only the last two have arrived. */
  function partlyLoaded(): Array<{ id: string }> {
    const results: Array<{ id: string }> = new Array<{ id: string }>(4);
    results[2] = { id: 'rope' };
    results[3] = { id: 'lamp' };
    return results;
  }

  const kinds: Record<
    string,
    (results$: Pod<Array<{ id: string }>>) => ReadonlyPod<Array<{ id: string }>>
  > = {
    'a list': (results$) => results$,
    'a read-only list': (results$) => results$.readonly(),
    'a computed list': (results$) => pod(() => results$.get()),
  };

  for (const [kind, listOf] of Object.entries(kinds)) {
    it(`renders a row for each item of ${kind} and none for an empty slot`, () => {
      const results$ = pod(partlyLoaded());
      const keysAsked: number[] = [];

      const { container } = render(
        <ul>
          <Satellite.Each
            pod={listOf(results$)}
            keyExtractor={(result, index) => {
              keysAsked.push(index);
              return result.id;
            }}
          >
            {(result$, index) => (
              <li>
                {index}:{result$.id.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      expect(container.textContent).toBe('2:rope3:lamp');
      expect(keysAsked).toEqual([2, 3]);
    });
  }

  it('renders the rows of a list with empty slots on a server', () => {
    const results$ = pod(partlyLoaded());

    const html = renderToString(
      <ul>
        <Satellite.Each pod={results$}>{(result$) => <li>{result$.id.get()}</li>}</Satellite.Each>
      </ul>,
    );

    // (React 16.8 and 17 mark the root element of a string render)
    expect(html.replace(' data-reactroot=""', '')).toBe('<ul><li>rope</li><li>lamp</li></ul>');
  });

  it('adds the row of a slot that is filled, and leaves the others alone', () => {
    const results$ = pod(partlyLoaded());
    const { container } = render(
      <ul>
        <Satellite.Each pod={results$}>{(result$) => <li>{result$.id.get()}</li>}</Satellite.Each>
      </ul>,
    );
    const rope = container.querySelector('li');

    act(() => results$[0].set({ id: 'tent' }));

    expect(container.textContent).toBe('tentropelamp');
    expect(container.querySelectorAll('li')[1]).toBe(rope);
  });

  it('takes away the row of an item whose slot is emptied', () => {
    const results$ = pod([{ id: 'tent' }, { id: 'rope' }]);
    const { container } = render(
      <ul>
        <Satellite.Each pod={results$}>{(result$) => <li>{result$.id.get()}</li>}</Satellite.Each>
      </ul>,
    );

    act(() => {
      const emptied = results$.peek().slice();
      delete emptied[0];
      results$.set(emptied);
    });

    expect(container.querySelectorAll('li')).toHaveLength(1);
    expect(container.textContent).toBe('rope');
  });

  it('renders an item that is undefined, which is no empty slot', () => {
    const results$ = pod<Array<string | undefined>>([undefined, 'lamp']);

    const { container } = render(
      <ul>
        <Satellite.Each pod={results$}>
          {(result$) => <li>{String(result$.get())}</li>}
        </Satellite.Each>
      </ul>,
    );

    expect(container.textContent).toBe('undefinedlamp');
  });
});
