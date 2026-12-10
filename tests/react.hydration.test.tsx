import React, { Suspense, type ReactElement, type ReactNode } from 'react';
import { createRequire } from 'node:module';
import { sep } from 'node:path';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type Pod, type ReadonlyPod } from '../src';
import { Satellite, startHydration, useAsyncPod, usePodValue } from '../src/react';
import * as tracking from '../src/tracking';

/**
 * `hydrateRoot` and a `<Suspense>` boundary that is hydrated later exist from React 18
 * on. (`react-dom/client` is named in a variable below: React 16 and 17 have no such file.)
 */
const canHydrateInParts =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';
type AsyncAct = (work: () => Promise<void> | void) => Promise<void>;
type ClientEntry = typeof import('react-dom/client');

async function loadClient(): Promise<{ hydrateRoot: ClientEntry['hydrateRoot']; act: AsyncAct }> {
  const clientEntry = 'react-dom/client';
  const { hydrateRoot } = (await import(/* @vite-ignore */ clientEntry)) as ClientEntry;
  return { hydrateRoot, act: (React as unknown as { act: AsyncAct }).act };
}

/**
 * A page of two parts, as a server streams it: a shell that is hydrated at once, and
 * a panel inside `<Suspense>` that is hydrated when `finishLoading()` is called. The
 * panel has an input next to what it shows, which stands for what a user typed.
 */
function createStreamedPage(
  Shell: () => ReactElement,
  PanelReader: () => ReactElement,
  /** Hooks the panel calls before it finds out that it has to wait. */
  usePanelHooks: () => void = () => {},
) {
  let isLoaded = true;
  let finish: () => void = () => {};
  const loading = new Promise<void>((resolve) => {
    finish = resolve;
  });
  function Panel() {
    usePanelHooks();
    if (!isLoaded) {
      throw loading;
    }
    return (
      <section>
        <output id="panel">
          <PanelReader />
        </output>
        <input id="draft" defaultValue="Server title" />
      </section>
    );
  }
  const app = (
    <div>
      <output id="shell">
        <Shell />
      </output>
      <Suspense fallback={<p>loading</p>}>
        <Panel />
      </Suspense>
    </div>
  );
  const container = document.createElement('main');
  document.body.append(container);
  container.innerHTML = renderToString(app);
  const recoverableErrors: unknown[] = [];
  return {
    container,
    recoverableErrors,
    text: (id: string) => container.querySelector(`#${id}`)?.textContent,
    draft: () => container.querySelector<HTMLInputElement>('#draft'),
    /** Hydrates the shell; the panel is not ready, so React leaves its HTML alone. */
    async hydrateShell() {
      const { hydrateRoot, act } = await loadClient();
      isLoaded = false;
      let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      await act(() => {
        root = hydrateRoot(container, app, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });
      return async () => act(() => root?.unmount());
    },
    async finishLoading() {
      const { act } = await loadClient();
      await act(async () => {
        isLoaded = true;
        finish();
        await loading;
      });
    },
  };
}

describe('hydrating a streamed page whose pod changed before its last part was hydrated', () => {
  afterEach(() => {
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  const queue$ = pod('Triage');
  const readQueue = (): string => queue$.get();
  const readQueueAgain = (): string => queue$.get();
  const label$ = pod(() => `Queue: ${queue$.get()}`);

  const readers: Record<string, () => ReactElement> = {
    'the pod': () => <>{usePodValue(queue$)}</>,
    'a selector': () => <>{usePodValue(readQueue)}</>,
    'another selector': () => <>{usePodValue(readQueueAgain)}</>,
    'an inline selector': () => <>{usePodValue(() => queue$.get())}</>,
    '<Satellite> with the pod': () => <Satellite>{queue$}</Satellite>,
    '<Satellite> with a render function': () => <Satellite>{() => queue$.get()}</Satellite>,
    'a computed pod': () => <>{usePodValue(label$).replace('Queue: ', '')}</>,
  };
  const pairs: Array<[shell: string, panel: string]> = [
    ['the pod', 'the pod'],
    ['the pod', 'a selector'],
    ['a selector', 'the pod'],
    ['a selector', 'another selector'],
    ['the pod', 'an inline selector'],
    ['the pod', '<Satellite> with the pod'],
    ['a selector', '<Satellite> with a render function'],
    ['a computed pod', 'the pod'],
    ['the pod', 'a computed pod'],
  ];

  for (const [shellReader, panelReader] of pairs) {
    it.runIf(canHydrateInParts)(
      `keeps the last part's DOM when the shell reads ${shellReader} and that part reads ${panelReader}`,
      async () => {
        const page = createStreamedPage(readers[shellReader], readers[panelReader]);
        const draft = page.draft();
        const unmount = await page.hydrateShell();
        (draft as HTMLInputElement).value = 'Typed before hydration';
        const { act } = await loadClient();

        await act(() => queue$.set('Support'));
        expect(page.text('shell')).toBe('Support');
        expect(page.text('panel')).toBe('Triage');
        await page.finishLoading();

        expect(page.recoverableErrors).toEqual([]);
        expect(page.text('panel')).toBe('Support');
        expect(page.draft()).toBe(draft);
        expect(page.draft()?.value).toBe('Typed before hydration');
        await unmount();
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'gives a root that is hydrated later, from newer HTML, the values of now once startHydration() was called',
    async () => {
      const { hydrateRoot, act } = await loadClient();
      const Status = (): ReactElement => <output id="status">{usePodValue(queue$)}</output>;
      const SidePanel = (): ReactElement => (
        <section>
          <output id="side">{usePodValue(queue$)}</output>
          <input id="note" defaultValue="Ticket from the server" />
        </section>
      );
      const primary = document.createElement('main');
      const secondary = document.createElement('aside');
      document.body.append(primary, secondary);
      primary.innerHTML = renderToString(<Status />);
      let primaryRoot: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      await act(() => {
        primaryRoot = hydrateRoot(primary, <Status />);
      });
      await act(() => queue$.set('Support'));

      // Newer HTML arrives from the server, which rendered it with what the pod holds now.
      // (This test makes that HTML in the browser, where a string is made like a part
      // that is hydrated: `startHydration()` is what makes it show the values of now.)
      startHydration();
      secondary.innerHTML = renderToString(<SidePanel />);
      expect(secondary.querySelector('#side')?.textContent).toBe('Support');
      const note = secondary.querySelector<HTMLInputElement>('#note');
      (note as HTMLInputElement).value = 'New side panel note';
      const recoverableErrors: unknown[] = [];
      let secondaryRoot: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      startHydration();
      await act(() => {
        secondaryRoot = hydrateRoot(secondary, <SidePanel />, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });

      expect(recoverableErrors).toEqual([]);
      expect(secondary.querySelector('#side')?.textContent).toBe('Support');
      expect(secondary.querySelector('#note')).toBe(note);
      expect(note?.value).toBe('New side panel note');
      await act(() => {
        primaryRoot?.unmount();
        secondaryRoot?.unmount();
      });
    },
  );
});

/**
 * A reader with an inline selector: every render makes another store, and React moves
 * its subscription over. (Its pod is declared out here, beside it: the React Compiler
 * moves such a selector out of the component, to where a pod of a test would not be.)
 */
const inlineQueue$ = pod('Triage');
const InlineReader = (): ReactElement => <>{usePodValue(() => inlineQueue$.get())}</>;

/** Shows `fallback` in place of a child that threw. */
class ErrorBoundary extends React.Component<
  { children: ReactNode; fallback: string },
  { hasFailed: boolean }
> {
  override state = { hasFailed: false };
  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }
  override render(): ReactNode {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}

describe('hydrating the last part of a streamed page: what it may read, and how', () => {
  afterEach(() => {
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  const queue$ = pod('Triage');
  const other$ = pod('unrelated');
  const rows$ = pod([
    { id: 'preceding', queue: 'Earlier ticket' },
    { id: 'ticket', queue: 'Triage' },
  ]);
  const NoPodShell = (): ReactElement => <>static</>;

  /** Hydrates the shell, types into the panel, runs `change`, then lets the panel hydrate. */
  async function hydrateAround(
    page: ReturnType<typeof createStreamedPage>,
    change: () => void,
  ): Promise<{ draft: HTMLInputElement | null; unmount: () => Promise<void> }> {
    const draft = page.draft();
    const unmount = await page.hydrateShell();
    (draft as HTMLInputElement).value = 'Typed before hydration';
    const { act } = await loadClient();
    await act(change);
    await page.finishLoading();
    return { draft, unmount };
  }

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it is the first to read the pod that changed',
    async () => {
      const page = createStreamedPage(
        () => <>{usePodValue(other$)}</>,
        () => <>{usePodValue(queue$)}</>,
      );

      const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM on a page whose first part reads no pod, when it read one before it had to wait',
    async () => {
      const page = createStreamedPage(
        NoPodShell,
        () => <>{usePodValue(queue$)}</>,
        () => void usePodValue(other$),
      );

      const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM on a page that reads no pod before the write, once startHydration() was called',
    async () => {
      const page = createStreamedPage(NoPodShell, () => <>{usePodValue(queue$)}</>);
      startHydration();

      const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)('keeps its DOM when its selector only peeks', async () => {
    const peekQueue = (): string => queue$.peek();
    const page = createStreamedPage(
      () => <>{usePodValue(queue$)}</>,
      () => <>{usePodValue(peekQueue)}</>,
    );

    const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

    expect(page.recoverableErrors).toEqual([]);
    expect(page.draft()).toBe(draft);
    expect(draft?.value).toBe('Typed before hydration');
    await unmount();
  });

  it.runIf(canHydrateInParts)(
    'keeps its DOM when its selector reaches into an object that has become a string since',
    async () => {
      const createSelection = () =>
        pod<{ entry: { queue: string } | string }>({ entry: { queue: 'Triage' } });
      // The server renders with a copy of its own; the browser's has never been asked
      // for the pod of the field when the write comes, so the selector makes it
      let selection$ = createSelection();
      const readEntryQueue = (): string => {
        const entry$ = selection$.entry as unknown as {
          get(): unknown;
          queue: { get(): string };
        };
        return typeof entry$.get() === 'object' ? entry$.queue.get() : 'Closed';
      };
      const page = createStreamedPage(
        () => <>{usePodValue(queue$)}</>,
        () => <>{usePodValue(readEntryQueue)}</>,
      );
      expect(page.text('panel')).toBe('Triage');
      selection$ = createSelection();

      const { draft, unmount } = await hydrateAround(page, () => {
        queue$.set('Support');
        selection$.set({ entry: 'closed' });
      });

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Closed');
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when its selector reads a field named remove of an object that has become a list since',
    async () => {
      type Entry = { queue: string; remove: string } | string[];
      const createSelection = () =>
        pod<{ entry: Entry }>({ entry: { queue: 'Triage', remove: 'Triage' } });
      let selection$ = createSelection();
      // `remove` is a method of a list: of the object it was then, it is the field
      const readEntryField = (): string => {
        const entry$ = selection$.entry as unknown as { get(): unknown; remove: { get(): string } };
        return Array.isArray(entry$.get()) ? 'Closed' : entry$.remove.get();
      };
      const page = createStreamedPage(
        () => <>{usePodValue(queue$)}</>,
        () => <>{usePodValue(readEntryField)}</>,
      );
      expect(page.text('panel')).toBe('Triage');
      selection$ = createSelection();

      const { draft, unmount } = await hydrateAround(page, () => {
        queue$.set('Support');
        selection$.set({ entry: ['Archived ticket'] });
      });

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Closed');
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it reads the pod of a row that has moved up since',
    async () => {
      const heldQueue$ = rows$[1].queue;
      const page = createStreamedPage(
        () => <>{usePodValue(rows$.length)}</>,
        () => <>{usePodValue(heldQueue$)}</>,
      );

      const { draft, unmount } = await hydrateAround(page, () => {
        rows$.remove((row) => row.id === 'preceding');
        rows$[0].queue.set('Support');
      });

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it reads the pod of a row that was removed since',
    async () => {
      const removedQueue$ = rows$[0].queue;
      const page = createStreamedPage(
        () => <>{usePodValue(rows$.length)}</>,
        () => <>{usePodValue(removedQueue$) ?? 'gone'}</>,
      );
      expect(page.text('panel')).toBe('Earlier ticket');

      const { draft, unmount } = await hydrateAround(page, () =>
        rows$.remove((row) => row.id === 'preceding'),
      );

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('gone');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it reads a row by position, which another row has now',
    async () => {
      const page = createStreamedPage(
        () => <>{usePodValue(rows$.length)}</>,
        () => <>{usePodValue(() => rows$[0].queue.get())}</>,
      );

      const { draft, unmount } = await hydrateAround(page, () =>
        rows$.remove((row) => row.id === 'preceding'),
      );

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Triage');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it reads a position that the pod of a later row has moved into',
    async () => {
      // (A pod is held for the second row, so that it is that pod which moves up)
      const heldSecond$ = rows$[1];
      const page = createStreamedPage(
        () => <>{usePodValue(rows$.length)}</>,
        () => <>{usePodValue(() => rows$[0].queue.get())}</>,
      );
      expect(page.text('panel')).toBe('Earlier ticket');

      const { draft, unmount } = await hydrateAround(page, () => {
        rows$.remove((row) => row.id === 'preceding');
        rows$[0].queue.set('Support');
      });

      expect(page.recoverableErrors).toEqual([]);
      expect(rows$[0]).toBe(heldSecond$);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps its DOM when it reads a computed pod whose comparator had kept an earlier value',
    async () => {
      const source$ = pod('Triage');
      const sticky$ = pod(
        () => source$.get(),
        (nextQueue: string) => nextQueue === 'Triage',
      );
      sticky$.peek();
      // Before the page is rendered, on the server as here: the comparator keeps Triage
      source$.set('Escalating');
      const page = createStreamedPage(
        () => <>{usePodValue(source$)}</>,
        () => <>{usePodValue(sticky$)}</>,
      );
      expect(page.text('panel')).toBe('Triage');
      // As an app does right before `hydrateRoot()`: the HTML shows the pods of now
      startHydration();

      const { draft, unmount } = await hydrateAround(page, () => source$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Triage');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'holds what the pods held when hydration started only weakly once the hydrated page is unmounted',
    async () => {
      const Reader = (): ReactElement => <>{usePodValue(queue$)}</>;
      const page = createStreamedPage(Reader, Reader);
      startHydration();
      const { act } = await loadClient();
      const unmount = await page.hydrateShell();
      await act(() => queue$.set('Support'));
      await page.finishLoading();
      expect(tracking.stateRecord).not.toBeInstanceOf(WeakRef);
      expect(tracking.stateRecord?.deref()?.hasRecordedChange).toBe(true);

      await unmount();
      await Promise.resolve();

      expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps it while a store of the hydrated page is exchanged for another in one commit',
    async () => {
      const page = createStreamedPage(InlineReader, InlineReader);
      startHydration();
      const { act } = await loadClient();
      const unmount = await page.hydrateShell();

      await act(() => inlineQueue$.set('Support'));
      await Promise.resolve();

      expect(tracking.stateRecord).toBeDefined();
      await page.finishLoading();
      expect(page.recoverableErrors).toEqual([]);
      await unmount();
    },
  );

  for (const kind of ['a selector', 'a <Satellite> render function'] as const) {
    it.runIf(canHydrateInParts)(
      `keeps its DOM when ${kind} in it throws for the values of now, and shows the error after`,
      async () => {
        const readIfAllowed = (): string => {
          const queue = queue$.get();
          if (queue === 'Support') {
            throw new Error('Ticket detail temporarily unavailable');
          }
          return queue;
        };
        const Status = (): ReactElement =>
          kind === 'a selector' ? (
            <>{usePodValue(readIfAllowed)}</>
          ) : (
            <Satellite>{readIfAllowed}</Satellite>
          );
        const page = createStreamedPage(
          () => <>{usePodValue(queue$)}</>,
          () => (
            <ErrorBoundary fallback="Unavailable">
              <Status />
            </ErrorBoundary>
          ),
        );

        const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

        expect(page.recoverableErrors).toEqual([]);
        expect(page.text('panel')).toBe('Unavailable');
        expect(page.draft()).toBe(draft);
        expect(draft?.value).toBe('Typed before hydration');
        await unmount();
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'hydrates a request that is shown as loading from its first render, after a pod has changed',
    async () => {
      const Request = (): ReactElement => {
        const report$ = useAsyncPod(async (title: string) => title, { initialArgs: ['First'] });
        const isLoading = usePodValue(report$.isLoading);
        const title = usePodValue(report$.data);
        return <>{isLoading ? 'loading' : title}</>;
      };
      const page = createStreamedPage(() => <>{usePodValue(queue$)}</>, Request);
      expect(page.text('panel')).toBe('loading');

      const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'hydrates a computed list after a pod has changed, with the rows the HTML has',
    async () => {
      const tickets$ = pod([{ id: 'a', title: 'First' }]);
      const openTickets$ = pod(() => tickets$.get().filter((ticket) => ticket.id !== 'closed'));
      // (A row that reads its item through a hook of its own, as a row component does)
      const Title = ({ title$ }: { title$: ReadonlyPod<string> }): ReactElement => (
        <i>{usePodValue(title$)}</i>
      );
      const page = createStreamedPage(
        () => <>{usePodValue(queue$)}</>,
        () => (
          <Satellite.Each pod={openTickets$} keyExtractor={(ticket) => ticket.id}>
            {(ticket$) => <Title title$={ticket$.title} />}
          </Satellite.Each>
        ),
      );

      const { draft, unmount } = await hydrateAround(page, () => queue$.set('Support'));

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('First');
      expect(page.draft()).toBe(draft);
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'makes a string also where the selector cannot be worked out for the values the page was hydrated with',
    async () => {
      const readSupportOnly = (): string => {
        if (queue$.get() !== 'Support') {
          throw new Error('Only the support queue has a summary');
        }
        return 'Support summary';
      };
      const Summary = (): ReactElement => <b>{usePodValue(readSupportOnly)}</b>;
      const Reader = (): ReactElement => <>{usePodValue(queue$)}</>;
      const page = createStreamedPage(Reader, Reader);
      const unmount = await page.hydrateShell();
      const { act } = await loadClient();
      await act(() => queue$.set('Support'));

      expect(renderToString(<Summary />)).toContain('Support summary');

      await page.finishLoading();
      await unmount();
    },
  );

  it('renders what the pods hold on a server, which has no window', () => {
    const Reader = (): ReactElement => <b>{usePodValue(queue$)}</b>;
    queue$.set('Escalations');
    vi.stubGlobal('window', undefined);
    try {
      expect(renderToString(<Reader />)).toContain('Escalations');
      expect(renderToString(<Satellite>{() => queue$.get()}</Satellite>)).toContain('Escalations');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.runIf(canHydrateInParts)(
    'makes a string from what the pods hold now, however long ago the page was hydrated',
    async () => {
      const Reader = (): ReactElement => <b>{usePodValue(queue$)}</b>;
      const page = createStreamedPage(Reader, Reader);
      const unmount = await page.hydrateShell();
      const { act } = await loadClient();
      await act(() => queue$.set('Support'));

      // A popup of a map, a preview of an email: made in the browser, from the state of now
      expect(renderToString(<Reader />)).toContain('Support');
      expect(renderToString(<Satellite>{() => queue$.get()}</Satellite>)).toContain('Support');

      await page.finishLoading();
      expect(page.recoverableErrors).toEqual([]);
      await unmount();
    },
  );
});

describe('hydrating after a pod changed, as React in development checks it', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  const count$ = pod(1);
  const tally$ = pod({ count: 1 });
  const tickets$ = pod([{ title: 'First' }]);
  const readTally = (): { count: number } => ({ ...tally$.get() });
  const isSameTally = (next: { count: number }, previous: { count: number }): boolean =>
    next.count === previous.count;
  const readOddCount = (): number => {
    const count = count$.get();
    if (count % 2 === 0) {
      throw new Error('Only odd counts can be shown');
    }
    return count;
  };

  /**
   * A copy of React's client of its own: React logs that warning once per copy, and
   * every test here must be able to meet it. (Required, not imported: a module that
   * was imported is imported once.)
   */
  function loadFreshClient(): ClientEntry {
    const requireModule = createRequire(import.meta.url);
    for (const path of Object.keys(requireModule.cache)) {
      if (path.includes(`${sep}react-dom${sep}`)) {
        delete requireModule.cache[path];
      }
    }
    return requireModule('react-dom/client') as ClientEntry;
  }

  /**
   * Makes the HTML of `reader`, writes `change` after hydration has started, then
   * hydrates it. React (in development) asks a store twice in a row what the server
   * rendered, and logs an error when the two answers differ.
   */
  async function hydrateAfterChange(
    reader: () => ReactElement,
    change: () => void,
  ): Promise<{ text: string | null; errors: string[]; recoverableErrors: unknown[] }> {
    const app = (
      <ErrorBoundary fallback="Unavailable">
        <i>{React.createElement(reader)}</i>
      </ErrorBoundary>
    );
    const container = document.createElement('main');
    document.body.append(container);
    container.innerHTML = renderToString(app);
    startHydration();
    change();
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...message: unknown[]) => {
      errors.push(message.join(' '));
    });
    const recoverableErrors: unknown[] = [];
    const { act } = await loadClient();
    const { hydrateRoot } = loadFreshClient();
    // (Without it React logs that `act()` is not expected here)
    const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
    try {
      await act(() => {
        root = hydrateRoot(container, app, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });
      const text = container.textContent;
      await act(() => root?.unmount());
      return { text, errors, recoverableErrors };
    } finally {
      delete actEnvironment.IS_REACT_ACT_ENVIRONMENT;
    }
  }

  const readers: Record<string, [reader: () => ReactElement, shown: string]> = {
    'usePodValue with the pod': [() => <>{usePodValue(count$)}</>, '2'],
    '<Satellite> with the pod': [() => <Satellite>{count$}</Satellite>, '2'],
    '<Satellite> with a render function': [() => <Satellite>{() => count$.get()}</Satellite>, '2'],
    '<Satellite.Each>': [
      () => <Satellite.Each pod={tickets$}>{(ticket$) => ticket$.title.get()}</Satellite.Each>,
      'First',
    ],
  };

  for (const [name, [reader, shown]] of Object.entries(readers)) {
    it.runIf(canHydrateInParts)(
      `gives React one answer twice for ${name}, and shows the value of now after`,
      async () => {
        const page = await hydrateAfterChange(reader, () => count$.set(2));

        expect(page.errors).toEqual([]);
        expect(page.recoverableErrors).toEqual([]);
        expect(page.text).toBe(shown);
      },
    );
  }

  it.runIf(canHydrateInParts)(
    'gives React one answer twice for a selector that makes a new object at every call',
    async () => {
      const page = await hydrateAfterChange(
        () => <>{usePodValue(readTally).count}</>,
        () => tally$.count.set(2),
      );

      expect(page.errors).toEqual([]);
      expect(page.recoverableErrors).toEqual([]);
      expect(page.text).toBe('2');
    },
  );

  it.runIf(canHydrateInParts)(
    'gives React one answer twice for such a selector with an equality function',
    async () => {
      const page = await hydrateAfterChange(
        () => <>{usePodValue(readTally, isSameTally).count}</>,
        () => tally$.count.set(2),
      );

      expect(page.errors).toEqual([]);
      expect(page.recoverableErrors).toEqual([]);
      expect(page.text).toBe('2');
    },
  );

  for (const kind of ['a selector', 'a <Satellite> render function'] as const) {
    it.runIf(canHydrateInParts)(
      `gives React one answer twice for ${kind} that throws for the values of now`,
      async () => {
        const page = await hydrateAfterChange(
          () =>
            kind === 'a selector' ? (
              <>{usePodValue(readOddCount)}</>
            ) : (
              <Satellite>{readOddCount}</Satellite>
            ),
          () => count$.set(2),
        );

        expect(page.errors.filter((error) => String(error).includes('getServerSnapshot'))).toEqual(
          [],
        );
        expect(page.recoverableErrors).toEqual([]);
        expect(page.text).toBe('Unavailable');
      },
    );
  }
});

/** The garbage collector itself, which Node gives to a program that asks for it this way. */
async function collectGarbage(): Promise<void> {
  const { setFlagsFromString } = await import('node:v8');
  const { runInNewContext } = await import('node:vm');
  setFlagsFromString('--expose-gc');
  // (A target a `WeakRef` gave out stays alive until the task that asked is over)
  await new Promise((resolve) => setTimeout(resolve));
  (runInNewContext('gc') as () => void)();
}

describe('how long the state a page was hydrated with is kept', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    restorePods();
    startHydration();
    document.body.innerHTML = '';
    recordHeldForTheTest = undefined;
  });

  /**
   * The record of the page under test, held strongly for as long as the test runs. Once the
   * badge has left, the engine holds it only weakly, and a garbage collection before the panel
   * hydrates takes it: the panel then renders the values of now, which one test below asks for
   * (with a `WeakRef` that has lost its target) and the others must not meet by chance.
   */
  let recordHeldForTheTest: tracking.StateRecord | undefined;

  const queue$ = pod('Triage');
  const catalog$ = pod([{ label: 'First' }]);

  /** A shell whose only reader of a pod is a badge that a click takes away. */
  function createPageWithBadge(): {
    page: ReturnType<typeof createStreamedPage>;
    dismissBadge: () => void;
  } {
    let dismissBadge: () => void = () => {};
    const Badge = (): ReactElement => <>{usePodValue(queue$)}</>;
    const Shell = (): ReactElement => {
      const [isShown, setIsShown] = React.useState(true);
      dismissBadge = () => setIsShown(false);
      return isShown ? <Badge /> : <>dismissed</>;
    };
    const page = createStreamedPage(Shell, () => <>{usePodValue(queue$)}</>);
    return { page, dismissBadge: () => dismissBadge() };
  }

  /** Hydrates the shell, types into the panel, then writes and takes the badge away. */
  async function dismissBeforePanel(
    page: ReturnType<typeof createStreamedPage>,
    dismissBadge: () => void,
  ): Promise<{ draft: HTMLInputElement | null; unmount: () => Promise<void> }> {
    startHydration();
    const draft = page.draft();
    const unmount = await page.hydrateShell();
    recordHeldForTheTest = tracking.stateRecord?.deref();
    (draft as HTMLInputElement).value = 'Typed before hydration';
    const { act } = await loadClient();
    await act(() => {
      queue$.set('Support');
      dismissBadge();
    });
    await Promise.resolve();
    return { draft, unmount };
  }

  it.runIf(canHydrateInParts)(
    'holds it only weakly once the last hydrated component has left, while a part still waits',
    async () => {
      const { page, dismissBadge } = createPageWithBadge();

      const { unmount } = await dismissBeforePanel(page, dismissBadge);

      expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
      await page.finishLoading();
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'keeps the DOM of a part hydrated after the last hydrated component has left',
    async () => {
      const { page, dismissBadge } = createPageWithBadge();
      const { draft, unmount } = await dismissBeforePanel(page, dismissBadge);

      await page.finishLoading();

      expect(page.recoverableErrors).toEqual([]);
      expect(page.text('panel')).toBe('Support');
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'holds it strongly again while that part is on screen, and weakly when it has left',
    async () => {
      const { page, dismissBadge } = createPageWithBadge();
      const { unmount } = await dismissBeforePanel(page, dismissBadge);

      await page.finishLoading();
      await Promise.resolve();

      expect(tracking.stateRecord).not.toBeInstanceOf(WeakRef);
      await unmount();
      await Promise.resolve();
      expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
    },
  );

  it.runIf(canHydrateInParts)('notes a write made while it is held weakly', async () => {
    const { page, dismissBadge } = createPageWithBadge();
    const { draft, unmount } = await dismissBeforePanel(page, dismissBadge);
    const { act } = await loadClient();
    const ticket$ = pod({ title: 'Server title' });

    // (A root that is first written now, while the record is held weakly)
    await act(() => ticket$.title.set('Edited'));
    const record = tracking.stateRecord?.deref() as tracking.StateRecord;
    await page.finishLoading();

    expect(tracking.readAsOf(record, () => ticket$.title.get())).toBe('Server title');
    expect(page.recoverableErrors).toEqual([]);
    expect(page.draft()).toBe(draft);
    await unmount();
  });

  it.runIf(canHydrateInParts)(
    'renders the values of now in a part hydrated after the garbage collector took it',
    async () => {
      // A reference whose target the garbage collector has taken
      vi.stubGlobal(
        'WeakRef',
        class {
          deref(): undefined {
            return undefined;
          }
        },
      );
      const { page, dismissBadge } = createPageWithBadge();
      const { unmount } = await dismissBeforePanel(page, dismissBadge);

      await page.finishLoading();

      expect(page.text('panel')).toBe('Support');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'ends it at once when the last hydrated component has left, in an engine without WeakRef',
    async () => {
      vi.stubGlobal('WeakRef', undefined);
      const { page, dismissBadge } = createPageWithBadge();

      const { unmount } = await dismissBeforePanel(page, dismissBadge);

      expect(tracking.stateRecord).toBeUndefined();
      await page.finishLoading();
      expect(page.text('panel')).toBe('Support');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'lets the garbage collector take it once the hydrated page is unmounted',
    async () => {
      const Reader = (): ReactElement => <>{usePodValue(queue$)}</>;
      const page = createStreamedPage(Reader, Reader);
      startHydration();
      const { act } = await loadClient();
      const unmount = await page.hydrateShell();
      await act(() => queue$.set('Support'));
      await page.finishLoading();
      await unmount();
      await Promise.resolve();
      const reference = tracking.stateRecord as WeakRef<object>;

      await collectGarbage();

      expect(reference.deref()).toBeUndefined();
    },
  );

  describe('on a page whose only reader is a list', () => {
    async function hydrateList(): Promise<() => Promise<void>> {
      const { hydrateRoot, act } = await loadClient();
      const List = (): ReactElement => (
        <Satellite.Each pod={catalog$}>{(row$) => <span>{row$.label.get()}</span>}</Satellite.Each>
      );
      const container = document.createElement('main');
      document.body.append(container);
      container.innerHTML = renderToString(<List />);
      startHydration();
      let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      await act(() => {
        root = hydrateRoot(container, <List />);
      });
      await act(() => catalog$[0].label.set('Second'));
      return async () => {
        await act(() => root?.unmount());
        await Promise.resolve();
      };
    }

    it.runIf(canHydrateInParts)('holds it strongly while the list is on screen', async () => {
      const unmount = await hydrateList();
      await Promise.resolve();

      expect(tracking.stateRecord).not.toBeInstanceOf(WeakRef);
      expect(tracking.stateRecord?.deref()?.hasRecordedChange).toBe(true);
      await unmount();
    });

    it.runIf(canHydrateInParts)('holds it only weakly once the list is unmounted', async () => {
      const unmount = await hydrateList();

      await unmount();

      expect(tracking.stateRecord).toBeInstanceOf(WeakRef);
    });
  });
});

describe('hydrating a part that reads the pod of a row a hydrated list gave it', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  interface Ticket {
    id: string;
    queue: string;
  }

  /**
   * A shell that shows a list of tickets, and a panel, hydrated later, that reads the
   * pod of the row the list gave out for the first ticket.
   */
  function createPageWithRowDetail(
    listOf: (tickets$: Pod<Ticket[]>) => ReadonlyPod<Ticket[]>,
    isKeyed: boolean,
  ) {
    const tickets$ = pod<Ticket[]>([{ id: 'ticket', queue: 'Triage' }]);
    const list$ = listOf(tickets$);
    let heldRow$: ReadonlyPod<Ticket> | undefined;
    const Shell = (): ReactElement => (
      <Satellite.Each pod={list$} keyExtractor={isKeyed ? (ticket) => ticket.id : undefined}>
        {(ticket$) => {
          heldRow$ = ticket$;
          return <b>{ticket$.queue.get()}</b>;
        }}
      </Satellite.Each>
    );
    const Detail = (): ReactElement => <>{usePodValue((heldRow$ as ReadonlyPod<Ticket>).queue)}</>;
    return { page: createStreamedPage(Shell, Detail), tickets$ };
  }

  const lists: Record<string, (tickets$: Pod<Ticket[]>) => ReadonlyPod<Ticket[]>> = {
    'a computed list': (tickets$) => pod(() => tickets$.get().filter((ticket) => ticket.id !== '')),
    'a computed list of new objects': (tickets$) =>
      pod(() => tickets$.get().map((ticket) => ({ ...ticket }))),
    'a list': (tickets$) => tickets$,
  };

  for (const [kind, listOf] of Object.entries(lists)) {
    for (const isKeyed of [true, false]) {
      it.runIf(canHydrateInParts)(
        `keeps its DOM when the row is of ${kind}${isKeyed ? ', keyed' : ''}, and changed before`,
        async () => {
          const { page, tickets$ } = createPageWithRowDetail(listOf, isKeyed);
          startHydration();
          const draft = page.draft();
          const unmount = await page.hydrateShell();
          (draft as HTMLInputElement).value = 'Typed before hydration';
          const { act } = await loadClient();

          await act(() => tickets$[0].queue.set('Support'));
          expect(page.text('shell')).toBe('Support');
          await page.finishLoading();

          expect(page.recoverableErrors).toEqual([]);
          expect(page.text('panel')).toBe('Support');
          expect(page.draft()).toBe(draft);
          expect(draft?.value).toBe('Typed before hydration');
          await unmount();
        },
      );
    }
  }
});

describe('hydrating a page whose shell reads pods through a list only', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    restorePods();
    startHydration();
    document.body.innerHTML = '';
  });

  /** As on a page that has just loaded: no record of the state is being kept. */
  function forgetTheRecord(): void {
    vi.stubGlobal('WeakRef', undefined);
    tracking.releaseStateRecord();
    vi.unstubAllGlobals();
  }

  it.runIf(canHydrateInParts)(
    'starts the record when the list is hydrated, so a later part keeps its DOM',
    async () => {
      const rows$ = pod([{ id: 'ticket', queue: 'Triage' }]);
      const page = createStreamedPage(
        () => (
          <Satellite.Each pod={rows$} keyExtractor={(row) => row.id}>
            {(row$) => row$.queue.get()}
          </Satellite.Each>
        ),
        () => <>{usePodValue(rows$[0].queue)}</>,
      );
      forgetTheRecord();
      const draft = page.draft();
      const unmount = await page.hydrateShell();
      (draft as HTMLInputElement).value = 'Typed before hydration';
      const { act } = await loadClient();

      await act(() => rows$[0].queue.set('Support'));
      expect(page.text('shell')).toBe('Support');
      await page.finishLoading();

      expect(page.recoverableErrors).toEqual([]);
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it.runIf(canHydrateInParts)(
    'starts the record when a list that has no row yet is hydrated, so a later part keeps its DOM',
    async () => {
      const rows$ = pod<{ id: string; queue: string }[]>([]);
      const page = createStreamedPage(
        () => (
          <Satellite.Each pod={rows$} keyExtractor={(row) => row.id}>
            {(row$) => row$.queue.get()}
          </Satellite.Each>
        ),
        () => <>{usePodValue(() => rows$.get().length)}</>,
      );
      forgetTheRecord();
      const draft = page.draft();
      const unmount = await page.hydrateShell();
      (draft as HTMLInputElement).value = 'Typed before hydration';
      const { act } = await loadClient();

      await act(() => rows$.set([{ id: 'ticket', queue: 'Support' }]));
      expect(page.text('shell')).toBe('Support');
      await page.finishLoading();

      expect(page.recoverableErrors).toEqual([]);
      expect(page.draft()).toBe(draft);
      expect(draft?.value).toBe('Typed before hydration');
      await unmount();
    },
  );

  it('starts no record when a list is rendered to a string', () => {
    const rows$ = pod([{ id: 'ticket', queue: 'Triage' }]);
    forgetTheRecord();

    renderToString(<Satellite.Each pod={rows$}>{(row$) => row$.queue.get()}</Satellite.Each>);

    expect(tracking.stateRecord).toBeUndefined();
  });
});
