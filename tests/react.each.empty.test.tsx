import React, { Suspense, useState, type ComponentType, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/**
 * A list that has never had a row is what nearly every page shows as it loads. These
 * tests hold what its component owes React while it waits for its first row: it hears
 * that row whichever way React rendered it, and a render React never commits, a string
 * render and an unmount leave nothing behind and log nothing.
 */

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;

interface Message {
  id: string;
  text: string;
}

const keyOf = (message: Message) => message.id;

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

function WaitsForever(): null {
  throw NEVER_READY;
}

function Messages({ messages$ }: { messages$: Pod<Message[]> }) {
  return (
    <ul>
      <Satellite.Each pod={messages$} keyExtractor={keyOf}>
        {(message$) => <li>{message$.text.get()}</li>}
      </Satellite.Each>
    </ul>
  );
}

function readItems(container: Element): string[] {
  return Array.from(container.querySelectorAll('li'), (item) => item.textContent ?? '');
}

/** Collects what React logs as an error while `work` runs. */
function collectErrors(work: () => void): unknown[][] {
  const logged: unknown[][] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  try {
    work();
  } finally {
    spy.mockRestore();
  }
  return logged;
}

describe('<Satellite.Each> of a list that has never had a row', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    vi.restoreAllMocks();
  });

  it('shows the first rows written after it mounted', () => {
    const messages$ = pod<Message[]>([]);
    const { container } = render(<Messages messages$={messages$} />);

    act(() => messages$.set([{ id: 'a', text: 'Hello' }]));

    expect(readItems(container)).toEqual(['Hello']);
  });

  it('shows the first rows under <StrictMode>', () => {
    const messages$ = pod<Message[]>([]);
    const { container, unmount } = render(
      <React.StrictMode>
        <Messages messages$={messages$} />
      </React.StrictMode>,
    );

    act(() => messages$.set([{ id: 'a', text: 'Hello' }]));
    expect(readItems(container)).toEqual(['Hello']);

    unmount();
    expect(countSubscribers(messages$)).toBe(0);
  });

  it('shows the first rows when they were written in the same launch as other changes', () => {
    const messages$ = pod<Message[]>([]);
    const { container } = render(<Messages messages$={messages$} />);

    act(() => {
      messages$.set([{ id: 'a', text: 'Hello' }]);
      messages$.set([]);
      messages$.set([{ id: 'b', text: 'Again' }]);
    });

    expect(readItems(container)).toEqual(['Again']);
  });

  it('shows its first rows after it was given another list that was empty too', () => {
    const inbox$ = pod<Message[]>([]);
    const archive$ = pod<Message[]>([]);
    function Mailbox() {
      const [folder, setFolder] = useState<'inbox' | 'archive'>('inbox');
      openArchive = () => setFolder('archive');
      return <Messages messages$={folder === 'inbox' ? inbox$ : archive$} />;
    }
    let openArchive = () => {};
    const { container } = render(<Mailbox />);
    act(() => openArchive());

    act(() => inbox$.set([{ id: 'a', text: 'Not shown' }]));
    act(() => archive$.set([{ id: 'b', text: 'Archived' }]));

    expect(readItems(container)).toEqual(['Archived']);
    expect(countSubscribers(inbox$)).toBe(0);
  });

  it('leaves nothing attached once it unmounts', () => {
    const messages$ = pod<Message[]>([]);
    const { unmount } = render(<Messages messages$={messages$} />);

    unmount();

    expect(countSubscribers(messages$)).toBe(0);
  });

  it('logs nothing when its list gets rows after it unmounted', () => {
    const messages$ = pod<Message[]>([]);
    const { unmount } = render(<Messages messages$={messages$} />);
    unmount();

    const errors = collectErrors(() => act(() => messages$.set([{ id: 'a', text: 'Late' }])));

    expect(errors).toEqual([]);
  });

  it('attaches nothing when it is rendered to a string', () => {
    const messages$ = pod<Message[]>([]);

    renderToString(<Messages messages$={messages$} />);

    expect(countSubscribers(messages$)).toBe(0);
  });

  itWithTransitions('attaches nothing in a render React never commits', () => {
    const live$ = pod<Message[]>([]);
    const pending$ = pod<Message[]>([]);
    let openPending = () => {};
    function Workspace() {
      const [workspace, setWorkspace] = useState<'live' | 'pending'>('live');
      openPending = () => startTransition?.(() => setWorkspace('pending'));
      return (
        <Suspense fallback={<p>loading</p>}>
          <Messages messages$={workspace === 'live' ? live$ : pending$} />
          {workspace === 'pending' ? <WaitsForever /> : null}
        </Suspense>
      );
    }
    render(<Workspace />);

    act(() => openPending());

    expect(countSubscribers(pending$)).toBe(0);
  });

  itWithTransitions(
    'logs nothing when the list of a render React never committed gets rows',
    () => {
      const pending$ = pod<Message[]>([]);
      let openPending = () => {};
      function Workspace() {
        const [workspace, setWorkspace] = useState<'live' | 'pending'>('live');
        openPending = () => startTransition?.(() => setWorkspace('pending'));
        return (
          <Suspense fallback={<p>loading</p>}>
            {workspace === 'live' ? (
              <p>live</p>
            ) : (
              <>
                <Messages messages$={pending$} />
                <WaitsForever />
              </>
            )}
          </Suspense>
        );
      }
      const { container } = render(<Workspace />);
      act(() => openPending());

      const errors = collectErrors(() => act(() => pending$.set([{ id: 'a', text: 'Hi' }])));

      expect(errors).toEqual([]);
      expect(container.textContent).toBe('live');
    },
  );

  it.runIf(Activity !== undefined)('shows the rows its list got while it was hidden', () => {
    const HiddenOrShown = Activity as NonNullable<typeof Activity>;
    const messages$ = pod<Message[]>([]);
    let show = () => {};
    function Page() {
      const [mode, setMode] = useState<'hidden' | 'visible'>('hidden');
      show = () => setMode('visible');
      return (
        <HiddenOrShown mode={mode}>
          <Messages messages$={messages$} />
        </HiddenOrShown>
      );
    }
    const { container } = render(<Page />);

    act(() => messages$.set([{ id: 'a', text: 'While hidden' }]));
    act(() => show());

    expect(readItems(container)).toEqual(['While hidden']);
  });
});
