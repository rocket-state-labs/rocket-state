import React, { Suspense, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite, type Pod, type ReadonlyPod } from '../src';
import { Satellite, startHydration, usePodValue } from '../src/react';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

/**
 * On React 19 and later the rows a launch changed in a long list are told to render
 * right away, and render in the very pass every reader of their pods renders in;
 * the list itself does not render (see `RowList.run`). These tests count React's
 * commits, a row's renders, and the commits at which a row and a `usePodValue`
 * reader of the same field show different text. The same check as the code's
 * decides what they expect: `tests/react.each.beforeReact19.test.tsx` runs the path
 * of older versions on the installed React.
 */

interface Message {
  id: number;
  text: string;
}

/** Long enough that one changed row is told to render, not built anew by the list. */
const LONG_LIST_LENGTH = 1000;
const WATCHED_INDEX = 499;
const WATCHED_ID = WATCHED_INDEX + 1;

/** React 19 and later render the sync, continuous and default lanes in one pass. */
const hasOneUrgentPass = typeof (React as { use?: unknown }).use === 'function';
const hasTransitions = typeof React.startTransition === 'function';
/** React 16.8 exports the Profiler as `unstable_Profiler` (stable from 16.9 on): same commits. */
const Profiler =
  React.Profiler ??
  (React as unknown as { unstable_Profiler: typeof React.Profiler }).unstable_Profiler;
/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;

function createMessages(): Message[] {
  return Array.from({ length: LONG_LIST_LENGTH }, (_, index) => ({
    id: index + 1,
    text: `Message ${index + 1}`,
  }));
}

const keyOf = (message: Message) => message.id;

/** Lets React render what a timer, a promise or a transition scheduled. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 6; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * Lets the microtasks of the task run: what React and the list do before the
 * browser may paint. (Five turns: React's render, the list's look at the rows it
 * told, and the render that look may ask for.)
 */
async function beforePaint(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

async function withoutActEnvironment(work: () => Promise<void>): Promise<void> {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const wasActEnvironment = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await work();
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = wasActEnvironment;
  }
}

interface WatchOptions {
  /** Shown before the reader. */
  extra?: ReactNode;
  /** The pod the lists show (the messages themselves unless given). */
  shownPod?: ReadonlyPod<Message[]>;
  /** Two lists of the same pod, side by side. */
  listCount?: number;
  /** Every row also reads this pod, which is not part of its item. */
  outsidePod?: Pod<string>;
  /** Puts the lists in a wrapper (an `<Activity>`, a boundary). */
  wrapLists?: (lists: ReactElement) => ReactElement;
}

/**
 * Long lists, a reader of one row's text beside them, and a `<Profiler>` that counts
 * React's commits and notes every commit at which the reader and the row (in any
 * list) disagree.
 */
function mountWatchedList(messages$: Pod<Message[]>, options: WatchOptions = {}) {
  const renders = new Map<number, number>();
  let commits = 0;
  let tornCommits = 0;
  const outsidePod = options.outsidePod;
  function renderRow(message$: ReadonlyPod<Message>) {
    const message = message$.get();
    renders.set(message.id, (renders.get(message.id) ?? 0) + 1);
    return (
      <li data-id={message.id}>
        {message.text}
        {outsidePod === undefined ? '' : ` ${outsidePod.get()}`}
      </li>
    );
  }
  // (Taken once: the pod of an item follows its item when the list resizes)
  const watchedText$ = messages$[WATCHED_INDEX].text;
  function Reader() {
    return <h2>{usePodValue(watchedText$)}</h2>;
  }
  let container: HTMLElement | undefined;
  const readRowTexts = () =>
    Array.from(container?.querySelectorAll(`li[data-id="${WATCHED_ID}"]`) ?? [], (row) =>
      outsidePod === undefined ? row.textContent : row.textContent?.replace(/ \S+$/, ''),
    );
  const onRender = () => {
    commits += 1;
    const readerText = container?.querySelector('h2')?.textContent;
    if (readRowTexts().some((text) => text !== readerText)) {
      tornCommits += 1;
    }
  };
  const lists = (
    <>
      {Array.from({ length: options.listCount ?? 1 }, (_, index) => (
        <ul key={index}>
          <Satellite.Each pod={options.shownPod ?? messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>
      ))}
    </>
  );
  const result = render(
    <Profiler id="list" onRender={onRender}>
      <div>
        {options.extra}
        <Reader />
        {options.wrapLists === undefined ? lists : options.wrapLists(lists)}
      </div>
    </Profiler>,
  );
  container = result.container;
  return {
    ...result,
    renders,
    readRowText: () => readRowTexts()[0],
    readRowTexts,
    readReaderText: () => result.container.querySelector('h2')?.textContent,
    readListTexts: () =>
      Array.from(result.container.querySelectorAll('li'), (row) => row.textContent),
    /** Forgets what was counted so far (the mount). */
    startCounting() {
      renders.clear();
      commits = 0;
      tornCommits = 0;
    },
    counts: () => ({ commits, tornCommits, rowRenders: renders.get(WATCHED_ID) ?? 0 }),
  };
}

describe('<Satellite.Each>: a changed row of a long list renders in the pass of its readers', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('takes one commit for a write made inside act()', () => {
    const messages$ = pod(createMessages());
    const list = mountWatchedList(messages$);
    list.startCounting();

    act(() => messages$[WATCHED_INDEX].text.set('Liftoff'));

    expect(list.readRowText()).toBe('Liftoff');
    expect(list.counts()).toEqual({
      commits: hasOneUrgentPass ? 1 : 2,
      tornCommits: hasOneUrgentPass ? 0 : 1,
      rowRenders: 1,
    });
  });

  for (const [context, schedule] of [
    ['a timer', (write: () => void) => setTimeout(write, 0)],
    ['a microtask', (write: () => void) => queueMicrotask(write)],
    ['a promise callback', (write: () => void) => void Promise.resolve().then(write)],
  ] as const) {
    it.runIf(hasOneUrgentPass)(`takes one commit for a write made in ${context}`, async () => {
      await withoutActEnvironment(async () => {
        const messages$ = pod(createMessages());
        const list = mountWatchedList(messages$);
        list.startCounting();

        schedule(() => messages$[WATCHED_INDEX].text.set('Orbit'));
        await settle();

        expect(list.readRowText()).toBe('Orbit');
        expect(list.counts()).toEqual({ commits: 1, tornCommits: 0, rowRenders: 1 });
      });
    });
  }

  it.runIf(hasOneUrgentPass)(
    'renders a row told in a timer that no store reads with the list, in one commit',
    async () => {
      await withoutActEnvironment(async () => {
        // No `usePodValue` reader: React would render the row's request alone, later
        // than the look at the rows it was told, which then has the list render it
        const messages$ = pod(createMessages());
        let commits = 0;
        const rowRenders: string[] = [];
        const { container } = render(
          <Profiler id="list" onRender={() => (commits += 1)}>
            <ul>
              <Satellite.Each pod={messages$} keyExtractor={keyOf}>
                {(message$) => {
                  const message = message$.get();
                  if (message.id === WATCHED_ID) {
                    rowRenders.push(message.text);
                  }
                  return <li>{message.text}</li>;
                }}
              </Satellite.Each>
            </ul>
          </Profiler>,
        );
        commits = 0;
        rowRenders.length = 0;

        setTimeout(() => messages$[WATCHED_INDEX].text.set('Alone'), 0);
        await settle();

        expect(container.querySelectorAll('li')[WATCHED_INDEX]?.textContent).toBe('Alone');
        expect(rowRenders).toEqual(['Alone']);
        expect(commits).toBe(1);
      });
    },
  );

  it.runIf(hasOneUrgentPass)('takes one commit for a write made in a click', async () => {
    await withoutActEnvironment(async () => {
      const messages$ = pod(createMessages());
      const list = mountWatchedList(messages$, {
        extra: <button onClick={() => messages$[WATCHED_INDEX].text.set('Clicked')}>write</button>,
      });
      list.startCounting();

      (list.container.querySelector('button') as HTMLButtonElement).click();
      await settle();

      expect(list.readRowText()).toBe('Clicked');
      expect(list.counts()).toEqual({ commits: 1, tornCommits: 0, rowRenders: 1 });
    });
  });

  it.runIf(hasOneUrgentPass)(
    'renders the row in the commit that follows a write made in a layout effect',
    () => {
      const messages$ = pod(createMessages());
      let writeOnCommit: (text: string) => void = () => undefined;
      function Writer() {
        const [text, setText] = React.useState('');
        writeOnCommit = setText;
        React.useLayoutEffect(() => {
          if (text !== '') {
            messages$[WATCHED_INDEX].text.set(text);
          }
        }, [text]);
        return null;
      }
      const list = mountWatchedList(messages$, { extra: <Writer /> });
      list.startCounting();

      act(() => writeOnCommit('From a layout effect'));

      expect(list.readRowText()).toBe('From a layout effect');
      // The writer's own commit, then one commit for the row and the reader together
      expect(list.counts()).toEqual({ commits: 2, tornCommits: 0, rowRenders: 1 });
    },
  );

  it.runIf(hasTransitions)(
    'shows a row changed in a transition with every other reader before anything is painted',
    async () => {
      await withoutActEnvironment(async () => {
        const messages$ = pod(createMessages());
        const list = mountWatchedList(messages$);
        list.startCounting();

        React.startTransition(() => messages$[WATCHED_INDEX].text.set('In a transition'));
        // The reader renders in the urgent lane, and so does the row
        await beforePaint();
        expect(list.readReaderText()).toBe('In a transition');
        expect(list.readRowText()).toBe('In a transition');
        await settle();

        expect(list.readRowText()).toBe('In a transition');
        // From React 19 on the row's own request waits for the transition: the readers'
        // commit, then (a microtask later) the row told again with a render of the list,
        // then the transition, in which the row renders once more. Before React 19 the
        // list renders with the readers, and `<RowWaker>` tells the row from its commit.
        // Either way one commit shows the reader ahead of the row, before any paint.
        expect(list.counts()).toEqual(
          hasOneUrgentPass
            ? { commits: 3, tornCommits: 1, rowRenders: 2 }
            : { commits: 2, tornCommits: 1, rowRenders: 1 },
        );
      });
    },
  );

  it.runIf(hasTransitions)(
    'shows the latest of two transitions, the second made before the first committed',
    async () => {
      await withoutActEnvironment(async () => {
        const messages$ = pod(createMessages());
        const list = mountWatchedList(messages$);
        list.startCounting();

        React.startTransition(() => messages$[WATCHED_INDEX].text.set('First plan'));
        await beforePaint();
        expect(list.readRowText()).toBe(list.readReaderText());
        React.startTransition(() => messages$[WATCHED_INDEX].text.set('Second plan'));
        await beforePaint();
        expect(list.readReaderText()).toBe('Second plan');
        expect(list.readRowText()).toBe('Second plan');
        await settle();

        expect(list.readRowText()).toBe('Second plan');
        // Each transition takes what one takes (see the test before), but React renders
        // the two transitions as one: from React 19 on two urgent commits and their two
        // catch-ups, then the transition (the row rendered twice urgently, once in it);
        // before, the list and `<RowWaker>`'s commit twice
        expect(list.counts()).toEqual(
          hasOneUrgentPass
            ? { commits: 5, tornCommits: 2, rowRenders: 3 }
            : { commits: 4, tornCommits: 2, rowRenders: 2 },
        );
      });
    },
  );

  it.runIf(hasTransitions)(
    'shows a row changed in a transition a microtask after a flushSync() that shows its readers',
    async () => {
      await withoutActEnvironment(async () => {
        const messages$ = pod(createMessages());
        const list = mountWatchedList(messages$);

        React.startTransition(() => messages$[WATCHED_INDEX].text.set('Flushed'));
        flushSync(() => {});

        // `flushSync` renders the urgent lanes before it returns. From React 19 on the
        // row's request waits for the transition and the row is told again a microtask
        // later (the bindings cannot render synchronously without react-dom): until
        // then the row shows its old text. Nothing is painted in between.
        expect(list.readReaderText()).toBe('Flushed');
        expect(list.readRowText()).toBe(hasOneUrgentPass ? 'Message 500' : 'Flushed');
        await beforePaint();
        expect(list.readRowText()).toBe('Flushed');
        await settle();
      });
    },
  );

  it('renders the row when another part of the same pass throws into its error boundary', () => {
    const messages$ = pod(createMessages());
    function Fragile() {
      const text = usePodValue(messages$[WATCHED_INDEX].text);
      if (text === 'Breaks') {
        throw new Error('broken reader');
      }
      return <p>{text}</p>;
    }
    const list = mountWatchedList(messages$, {
      extra: (
        <ErrorBoundary>
          <Fragile />
        </ErrorBoundary>
      ),
    });
    list.startCounting();

    silenceErrorReports(() => {
      act(() => messages$[WATCHED_INDEX].text.set('Breaks'));
    });

    expect(list.readRowText()).toBe('Breaks');
    // From React 19 on the row is told with the reader that throws: React renders that
    // pass again at once, synchronously, to let the boundary catch, and the row renders
    // in both. Before, the row is told from the commit that follows, and renders once.
    expect(list.counts().rowRenders).toBe(hasOneUrgentPass ? 2 : 1);
    expect(list.counts().tornCommits).toBe(hasOneUrgentPass ? 0 : 1);
  });

  it('lets go of a row told to render whose list is taken away in the same launch', async () => {
    const messages$ = pod(createMessages());
    const isShown$ = pod(true);
    function MaybeList({ children }: { children: ReactElement }) {
      return usePodValue(isShown$) ? children : null;
    }
    const errors: unknown[] = [];
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => errors.push(args[0]);
    try {
      const list = mountWatchedList(messages$, {
        wrapLists: (lists) => <MaybeList>{lists}</MaybeList>,
      });
      list.startCounting();

      act(() => {
        launchPods(() => {
          messages$[WATCHED_INDEX].text.set('Gone with the list');
          isShown$.set(false);
        });
      });
      await beforePaint();

      expect(list.readListTexts()).toEqual([]);
      expect(list.readReaderText()).toBe('Gone with the list');
      expect(list.counts().commits).toBe(1);
      expect(countSubscribers(messages$)).toBe(0);
      expect(countSubscribers(messages$[WATCHED_INDEX])).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it.runIf(Activity !== undefined)(
    'shows a row that changed while its list was hidden by <Activity> once it is shown',
    () => {
      const ActivityBoundary = Activity as NonNullable<typeof Activity>;
      const messages$ = pod(createMessages());
      const mode$ = pod<'hidden' | 'visible'>('visible');
      function Shown({ children }: { children: ReactNode }) {
        return <ActivityBoundary mode={usePodValue(mode$)}>{children}</ActivityBoundary>;
      }
      const list = mountWatchedList(messages$, {
        wrapLists: (lists) => <Shown>{lists}</Shown>,
      });

      act(() => mode$.set('hidden'));
      act(() => messages$[WATCHED_INDEX].text.set('Changed while hidden'));
      list.startCounting();
      act(() => mode$.set('visible'));

      expect(list.readRowText()).toBe('Changed while hidden');
      // A hidden list holds no subscription, so it learns of the change from the
      // subscription React makes again when it is shown: the commit that shows it, and
      // the one of its catch-up, still show the row from before (as before this change;
      // both are made before the browser paints, the subscription being made in the
      // passive effects React runs at once after an urgent commit)
      expect(list.counts().tornCommits).toBeLessThanOrEqual(2);
      expect(list.counts().rowRenders).toBe(1);
      // And a change made while it is shown again is told as on any list
      list.startCounting();
      act(() => messages$[WATCHED_INDEX].text.set('Shown again'));
      expect(list.readRowText()).toBe('Shown again');
      expect(list.counts()).toEqual({
        commits: hasOneUrgentPass ? 1 : 2,
        tornCommits: hasOneUrgentPass ? 0 : 1,
        rowRenders: 1,
      });
    },
  );

  it('renders a changed row of a computed list in one commit', () => {
    const messages$ = pod(createMessages());
    // Another array at every change, holding the very items of the list
    const shown$ = pod(() => messages$.get().filter((message) => message.id > 0));
    const list = mountWatchedList(messages$, { shownPod: shown$ });
    list.startCounting();

    act(() => messages$[WATCHED_INDEX].text.set('Computed'));

    expect(list.readRowText()).toBe('Computed');
    // (On every version: a render of the list brings the copy of a computed list up to
    // date itself, and builds the changed row anew in that very pass)
    expect(list.counts()).toEqual({ commits: 1, tornCommits: 0, rowRenders: 1 });
  });

  it('renders every row once when a launch changes a pod they all read and one item', () => {
    const messages$ = pod(createMessages());
    const marker$ = pod('a');
    const list = mountWatchedList(messages$, { outsidePod: marker$ });
    list.startCounting();

    act(() => {
      launchPods(() => {
        marker$.set('b');
        messages$[WATCHED_INDEX].text.set('Both');
      });
    });

    const texts = list.readListTexts();
    expect(texts[WATCHED_INDEX]).toBe('Both b');
    expect(texts[0]).toBe('Message 1 b');
    expect(list.renders.size).toBe(LONG_LIST_LENGTH);
    expect([...list.renders.values()].every((count) => count === 1)).toBe(true);
    expect(list.counts().tornCommits).toBe(hasOneUrgentPass ? 0 : 1);
  });

  it('renders the row of each of two lists of the same pod in one commit', () => {
    const messages$ = pod(createMessages());
    const list = mountWatchedList(messages$, { listCount: 2 });
    list.startCounting();

    act(() => messages$[WATCHED_INDEX].text.set('Twice shown'));

    expect(list.readRowTexts()).toEqual(['Twice shown', 'Twice shown']);
    expect(list.counts()).toEqual({
      commits: hasOneUrgentPass ? 1 : 2,
      tornCommits: hasOneUrgentPass ? 0 : 1,
      rowRenders: 2,
    });
  });

  it('changes a row and removes another in one launch: one commit, the changed row rendered once', () => {
    const messages$ = pod(createMessages());
    const list = mountWatchedList(messages$);
    list.startCounting();

    act(() => {
      launchPods(() => {
        messages$[WATCHED_INDEX].text.set('Kept and changed');
        messages$.remove((message) => message.id === 3);
      });
    });

    const texts = list.readListTexts();
    expect(texts).toHaveLength(LONG_LIST_LENGTH - 1);
    expect(texts[2]).toBe('Message 4');
    expect(list.readRowText()).toBe('Kept and changed');
    expect(list.counts()).toEqual({ commits: 1, tornCommits: 0, rowRenders: 1 });
  });

  it('renders each changed row once in <StrictMode>, in one commit on React 19', () => {
    const messages$ = pod(createMessages());
    let commits = 0;
    let rowRenders = 0;
    function renderRow(message$: Pod<Message>) {
      const message = message$.get();
      if (message.id === WATCHED_ID) {
        rowRenders += 1;
      }
      return <li>{message.text}</li>;
    }
    const { container } = render(
      <React.StrictMode>
        <Profiler id="list" onRender={() => (commits += 1)}>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {renderRow}
            </Satellite.Each>
          </ul>
        </Profiler>
      </React.StrictMode>,
    );
    commits = 0;
    rowRenders = 0;

    act(() => messages$[WATCHED_INDEX].text.set('Strict'));

    expect(container.querySelectorAll('li')[WATCHED_INDEX]?.textContent).toBe('Strict');
    expect(commits).toBe(hasOneUrgentPass ? 1 : 2);
    // <StrictMode> calls every render function twice
    expect(rowRenders).toBe(2);
  });
});

/**
 * The list builds a row anew when it renders in the very pass the row was told in (a
 * parent renders it, its render function is another one, its shape changed). The row
 * then renders once, as the new row; the record of the row that was told is no longer
 * on screen, and must not be put in line when the told rows are looked at again a
 * microtask later: that would render and commit the list once more for nothing, after
 * a synchronous `act()` has returned (as React Testing Library's `fireEvent` makes it),
 * where React warns that an update was not wrapped in `act()`.
 */
describe('<Satellite.Each>: a told row the list builds anew in the same pass', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  /** Runs `work` in a synchronous `act()`, as a test of an app does, then lets the microtasks and timers run. */
  async function actThenSettle(work: () => void): Promise<unknown[]> {
    const errors: unknown[] = [];
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => errors.push(args[0]);
    try {
      act(work);
      await settle();
    } finally {
      console.error = originalConsoleError;
    }
    return errors;
  }

  function mountPage(rowCount: number, writeInClick: () => void, inlineRenderFunction: boolean) {
    const messages$ = pod(createMessages().slice(0, rowCount));
    let commits = 0;
    let rowRenders = 0;
    const renderRow = (message$: ReadonlyPod<Message>) => {
      const message = message$.get();
      if (message.id === 200) {
        rowRenders += 1;
      }
      return <li>{message.text}</li>;
    };
    function Page() {
      'use no memo'; // An inline render function must be another function at every render
      const [clicks, setClicks] = React.useState(0);
      return (
        <>
          <button
            onClick={() => {
              setClicks(clicks + 1);
              writeInClick();
            }}
          >
            {clicks}
          </button>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {inlineRenderFunction ? (message$) => renderRow(message$) : renderRow}
            </Satellite.Each>
          </ul>
        </>
      );
    }
    const { container } = render(
      <Profiler id="page" onRender={() => (commits += 1)}>
        <Page />
      </Profiler>,
    );
    commits = 0;
    return {
      messages$,
      container,
      click: () => (container.querySelector('button') as HTMLButtonElement).click(),
      counts: () => ({ commits, rowRenders }),
      startCounting() {
        commits = 0;
        rowRenders = 0;
      },
    };
  }

  it('a list of 300 rows whose parent renders in the same click: one commit, no warning', async () => {
    let write = () => {};
    const page = mountPage(300, () => write(), false);
    write = () => page.messages$[199].text.set('Clicked');
    page.startCounting();

    const errors = await actThenSettle(page.click);

    expect(page.container.querySelectorAll('li')[199]?.textContent).toBe('Clicked');
    expect(page.counts()).toEqual({ commits: 1, rowRenders: 1 });
    expect(errors).toEqual([]);
  });

  it('a long list with an inline render function whose parent renders in the same click: one commit, no warning', async () => {
    let write = () => {};
    const page = mountPage(LONG_LIST_LENGTH, () => write(), true);
    write = () => page.messages$[199].text.set('Clicked');
    page.startCounting();

    const errors = await actThenSettle(page.click);

    expect(page.container.querySelectorAll('li')[199]?.textContent).toBe('Clicked');
    expect(page.counts()).toEqual({ commits: 1, rowRenders: 1 });
    expect(errors).toEqual([]);
  });

  it('two writes in one handler, a row changed and then another removed: one commit, no warning', async () => {
    let write = () => {};
    const page = mountPage(LONG_LIST_LENGTH, () => write(), false);
    write = () => {
      page.messages$[199].text.set('Kept');
      page.messages$.remove((message) => message.id === 3);
    };
    page.startCounting();

    const errors = await actThenSettle(page.click);

    const texts = Array.from(page.container.querySelectorAll('li'), (row) => row.textContent);
    expect(texts).toHaveLength(LONG_LIST_LENGTH - 1);
    expect(texts[198]).toBe('Kept');
    expect(page.counts()).toEqual({ commits: 1, rowRenders: 1 });
    expect(errors).toEqual([]);
  });

  it('a satellite that adds an item in the same flush, after the row was told: one commit, no warning', async () => {
    let write = () => {};
    const page = mountPage(LONG_LIST_LENGTH, () => write(), false);
    const watchedText$ = page.messages$[199].text;
    const [stop] = satellite(() => {
      if (watchedText$.get() === 'Logged') {
        page.messages$.push({ id: 5000, text: 'Log entry' });
      }
    });
    write = () => watchedText$.set('Logged');
    page.startCounting();

    const errors = await actThenSettle(page.click);
    stop();

    const texts = Array.from(page.container.querySelectorAll('li'), (row) => row.textContent);
    expect(texts).toHaveLength(LONG_LIST_LENGTH + 1);
    expect(texts[199]).toBe('Logged');
    expect(page.counts()).toEqual({ commits: 1, rowRenders: 1 });
    expect(errors).toEqual([]);
  });
});

describe.runIf(hasTransitions)('<Satellite.Each>: a row told while the page hydrates', () => {
  afterEach(() => {
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  it('renders a changed row of a hydrated list while another part of the page still waits', async () => {
    type ClientEntry = typeof import('react-dom/client');
    const clientEntry = 'react-dom/client';
    const { hydrateRoot } = (await import(/* @vite-ignore */ clientEntry)) as ClientEntry;
    const asyncAct = (
      React as unknown as { act: (work: () => Promise<void> | void) => Promise<void> }
    ).act;
    const messages$ = pod(createMessages());
    let isLoaded = true;
    let finish: () => void = () => {};
    const loading = new Promise<void>((resolve) => {
      finish = resolve;
    });
    function Panel() {
      if (!isLoaded) {
        throw loading;
      }
      return <p id="panel">{usePodValue(messages$[0].text)}</p>;
    }
    function Reader() {
      return <h2>{usePodValue(messages$[WATCHED_INDEX].text)}</h2>;
    }
    const app = (
      <div>
        <Reader />
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>
        <Suspense fallback={<p>loading</p>}>
          <Panel />
        </Suspense>
      </div>
    );
    const container = document.createElement('main');
    document.body.append(container);
    container.innerHTML = renderToString(app);
    isLoaded = false;
    const recoverableErrors: unknown[] = [];
    let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
    await asyncAct(() => {
      root = hydrateRoot(container, app, {
        onRecoverableError: (error) => recoverableErrors.push(error),
      });
    });
    const readRow = () => container.querySelectorAll('li')[WATCHED_INDEX]?.textContent;

    await asyncAct(() => messages$[WATCHED_INDEX].text.set('While the panel waits'));

    expect(readRow()).toBe('While the panel waits');
    expect(container.querySelector('h2')?.textContent).toBe('While the panel waits');
    await asyncAct(async () => {
      isLoaded = true;
      finish();
      await loading;
    });
    expect(container.querySelector('#panel')?.textContent).toBe('Message 1');
    expect(readRow()).toBe('While the panel waits');
    expect(recoverableErrors).toEqual([]);
    await asyncAct(() => root?.unmount());
  });
});
