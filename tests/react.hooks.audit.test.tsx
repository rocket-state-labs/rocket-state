import React, { StrictMode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, satellite, type ComputedPod, type ReadonlyPod } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import {
  Satellite,
  useAsyncPod,
  usePod,
  usePodValue,
  useReducerPod,
  useSatellite,
  useSyncedPod,
} from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { act, cleanup, render } from './helpers/reactHarness';

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

/**
 * Renders `Screen` inside a `<Suspense>` boundary with a phase: `preview` is opened
 * in a transition, and a screen that throws `NEVER_READY` for it is rendered and
 * never committed. Every other phase is an ordinary update.
 */
function renderPhases<Phase extends string>(
  firstPhase: Phase,
  Screen: (props: { phase: Phase }) => React.ReactElement | null,
  isStrict = false,
) {
  let setPhase: (phase: Phase) => void = () => {};
  function App() {
    const [phase, setState] = useState<Phase>(firstPhase);
    setPhase = setState;
    return (
      <Suspense fallback={<p>loading</p>}>
        <Screen phase={phase} />
      </Suspense>
    );
  }
  const result = render(
    isStrict ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    ),
  );
  return {
    ...result,
    preview: (phase: Phase) => act(() => startTransition?.(() => setPhase(phase))),
    show: (phase: Phase) => act(() => setPhase(phase)),
  };
}

interface Import {
  revision: number;
  tickets: Array<{ id: string; title: string }>;
}
const COMMITTED: Import = { revision: 10, tickets: [{ id: 'a', title: 'Open ticket' }] };
const SPECULATIVE: Import = { revision: 100, tickets: [{ id: 'p', title: 'Speculative ticket' }] };
const APPROVED: Import = { revision: 20, tickets: [{ id: 'a', title: 'Approved ticket' }] };
const IMPORTS = {
  // (Not `committed`: the build shortens that name, and the tests run with it shortened too)
  onScreen: COMMITTED,
  speculative: SPECULATIVE,
  cancelled: COMMITTED,
  approved: APPROVED,
};
type ImportPhase = keyof typeof IMPORTS;

const keepsTheNewest = (next: Import, previous: Import): boolean =>
  next.revision > previous.revision;

describe('a preview that React never commits leaves nothing behind', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('in what is worked out from a synced pod', () => {
    /** The tester's ticket list: a synced import, a computed pod over it, and its readers. */
    function renderTicketList(
      shouldUpdate: ((next: Import, previous: Import) => boolean) | undefined,
      isStrict = false,
    ) {
      const heard: number[] = [];
      const screen = renderPhases<ImportPhase>(
        'onScreen',
        ({ phase }) => {
          const synced$ = useSyncedPod(IMPORTS[phase]);
          const published$ = usePod(() => synced$.get(), shouldUpdate) as ComputedPod<Import>;
          const revision = usePodValue(published$.revision);
          useLayoutEffect(() => published$.revision.onChange((value) => heard.push(value))[0], []);
          if (phase === 'speculative') {
            throw NEVER_READY;
          }
          return (
            <p>
              {revision}:
              <Satellite.Each pod={published$.tickets} keyExtractor={(ticket) => ticket.id}>
                {(ticket$) => ticket$.title.get()}
              </Satellite.Each>
            </p>
          );
        },
        isStrict,
      );
      return { ...screen, heard };
    }

    itWithTransitions(
      'gives a computed pod with a comparator back what it held, so a later update reaches it',
      () => {
        const { container, preview, show, heard } = renderTicketList(keepsTheNewest);

        preview('speculative');
        show('cancelled');
        expect(container.textContent).toBe('10:Open ticket');
        show('approved');

        expect(container.textContent).toBe('20:Approved ticket');
        expect(heard).toEqual([20]);
      },
    );

    itWithTransitions('does the same under <StrictMode>', () => {
      const { container, preview, show, heard } = renderTicketList(keepsTheNewest, true);

      preview('speculative');
      show('cancelled');
      show('approved');

      expect(container.textContent).toBe('20:Approved ticket');
      expect(heard).toEqual([20]);
    });

    itWithTransitions(
      'tells a listener of a computed pod nothing when the preview is cancelled',
      () => {
        const { container, preview, show, heard } = renderTicketList(undefined);

        preview('speculative');
        show('cancelled');

        expect(container.textContent).toBe('10:Open ticket');
        expect(heard).toEqual([]);
      },
    );

    itWithTransitions('still takes the preview when React commits it after all', () => {
      const { container, preview, heard } = renderTicketList(keepsTheNewest);

      preview('approved');

      expect(container.textContent).toBe('20:Approved ticket');
      expect(heard).toEqual([20]);
    });

    itWithTransitions(
      'gives a computed pod nobody listens to back what it held for its comparator',
      () => {
        let newest$: ComputedPod<Import> | undefined;
        const { preview, show } = renderPhases<ImportPhase>('onScreen', ({ phase }) => {
          const synced$ = useSyncedPod(IMPORTS[phase]);
          newest$ = usePod(() => synced$.get(), keepsTheNewest) as ComputedPod<Import>;
          const revision = newest$.peek().revision;
          if (phase === 'speculative') {
            throw NEVER_READY;
          }
          return <p>{revision}</p>;
        });

        preview('speculative');
        show('cancelled');
        show('approved');

        expect(newest$?.peek()).toBe(APPROVED);
      },
    );

    itWithTransitions(
      'lets a computed pod first worked out from the preview take the next value as a first one',
      () => {
        let newest$: ComputedPod<Import> | undefined;
        const { preview, show } = renderPhases<ImportPhase>('onScreen', ({ phase }) => {
          const synced$ = useSyncedPod(IMPORTS[phase]);
          newest$ = usePod(() => synced$.get(), keepsTheNewest) as ComputedPod<Import>;
          if (phase === 'speculative') {
            // (Read for the first time by the render that waits)
            newest$.peek();
            throw NEVER_READY;
          }
          return null;
        });

        preview('speculative');
        show('cancelled');

        expect(newest$?.peek()).toBe(COMMITTED);
      },
    );

    itWithTransitions(
      'gives a computed pod over two synced pods back what it held when both previews are cancelled',
      () => {
        const newest$: { current: ComputedPod<number> | undefined } = { current: undefined };
        const shown: number[] = [];
        const { preview, show } = renderPhases<ImportPhase>('onScreen', ({ phase }) => {
          const first$ = useSyncedPod(IMPORTS[phase].revision);
          const second$ = useSyncedPod(IMPORTS[phase].revision + 1);
          newest$.current = usePod(
            () => first$.get() + second$.get(),
            (next, previous) => next > previous,
          );
          const total = usePodValue(newest$.current);
          useLayoutEffect(() => {
            shown.push(total);
          });
          if (phase === 'speculative') {
            throw NEVER_READY;
          }
          return null;
        });

        preview('speculative');
        show('cancelled');
        show('approved');

        expect(newest$.current?.peek()).toBe(41);
        expect(shown).toEqual([21, 21, 41]);
      },
    );

    itWithTransitions(
      'runs a satellite again that read the computed pod while the preview was in',
      () => {
        let revision$: ComputedPod<number> | undefined;
        const seen: number[] = [];
        const nudge$ = pod(0);
        const { preview, show } = renderPhases<ImportPhase>('onScreen', ({ phase }) => {
          const synced$ = useSyncedPod(IMPORTS[phase]);
          revision$ = usePod(() => synced$.revision.get());
          if (phase === 'speculative') {
            throw NEVER_READY;
          }
          return null;
        });
        satellite(() => {
          nudge$.get();
          seen.push((revision$ as ComputedPod<number>).get());
        });

        preview('speculative');
        // Another pod wakes the satellite while the preview is in: it sees the preview
        act(() => nudge$.set(1));
        show('cancelled');

        expect(seen).toEqual([10, 100, 10]);
      },
    );

    const isSameRevision = (next: { revision: number }, previous: { revision: number }) =>
      next.revision === previous.revision;
    for (const selector of ['written in the component', 'kept for the component']) {
      itWithTransitions(
        `keeps the selection on screen, by reference, when a preview it was read in is cancelled (a selector ${selector})`,
        () => {
          const selections: object[] = [];
          const { preview, show } = renderPhases<ImportPhase>('onScreen', ({ phase }) => {
            const synced$ = useSyncedPod(IMPORTS[phase]);
            const select = () => ({ revision: synced$.revision.get() });
            const [keptSelect] = useState(() => select);
            const selection = usePodValue(
              selector === 'written in the component' ? select : keptSelect,
              isSameRevision,
            );
            useLayoutEffect(() => {
              selections.push(selection);
            });
            if (phase === 'speculative') {
              throw NEVER_READY;
            }
            return <p>{selection.revision}</p>;
          });

          preview('speculative');
          show('cancelled');

          expect(selections).toHaveLength(2);
          expect(selections[1]).toBe(selections[0]);
        },
      );
    }
  });

  describe('in the functions a commit calls', () => {
    type Workspace = 'alpha' | 'beta';

    /** The tester's publisher: a satellite, a reducer and a fetcher woken by a synced revision. */
    function usePublisher(revision$: ReadonlyPod<number>, workspace: Workspace, log: unknown[]) {
      const queue$ = useReducerPod(
        (entries: unknown[], action: { type: 'deliver'; revision: number }) => [
          ...entries,
          ['reduced', action.revision, workspace],
        ],
        [],
      );
      const request$ = useAsyncPod(async (revision: number) => {
        log.push(['fetched', revision, workspace]);
        return workspace;
      });
      useSatellite(() => {
        const revision = revision$.get();
        if (revision === 0) {
          return;
        }
        log.push(['sent', revision, workspace]);
        queue$.dispatch((type) => ({ type: type.deliver, revision }));
        void request$.fetch(revision);
      });
      return queue$;
    }

    const WORKSPACES = { alpha: 0, beta: 1 } as const;
    const EVERY_PATH_IN_BETA = [
      ['sent', 1, 'beta'],
      ['fetched', 1, 'beta'],
    ];

    it('runs a satellite, a reducer and a fetcher of the same component with the new render', () => {
      const log: unknown[] = [];
      let queue$: { peek(): unknown[] } | undefined;
      const { show } = renderPhases<Workspace>('alpha', ({ phase }) => {
        const revision$ = useSyncedPod(WORKSPACES[phase]);
        queue$ = usePublisher(revision$, phase, log);
        return <p>{phase}</p>;
      });

      show('beta');

      expect(log).toEqual(EVERY_PATH_IN_BETA);
      expect(queue$?.peek()).toEqual([['reduced', 1, 'beta']]);
    });

    it('runs them with the new render when they live in a child', () => {
      const log: unknown[] = [];
      function Child({
        revision$,
        workspace,
      }: {
        revision$: ReadonlyPod<number>;
        workspace: Workspace;
      }) {
        usePublisher(revision$, workspace, log);
        return null;
      }
      const { show } = renderPhases<Workspace>('alpha', ({ phase }) => {
        const revision$ = useSyncedPod(WORKSPACES[phase]);
        return <Child revision$={revision$} workspace={phase} />;
      });

      show('beta');

      expect(log).toEqual(EVERY_PATH_IN_BETA);
    });

    it('runs a satellite of a parent with the new render when a child mirrors the value', () => {
      const sent: unknown[] = [];
      const shared$ = pod<ReadonlyPod<number> | undefined>(undefined);
      function Mirror({ revision }: { revision: number }) {
        const revision$ = useSyncedPod(revision);
        useLayoutEffect(() => shared$.set(revision$), [revision$]);
        return null;
      }
      const { show } = renderPhases<Workspace>('alpha', ({ phase }) => {
        useSatellite(() => {
          const revision = shared$.get()?.get();
          if (revision !== undefined && revision > 0) {
            sent.push([revision, phase]);
          }
        });
        return <Mirror revision={WORKSPACES[phase]} />;
      });

      show('beta');

      expect(sent).toEqual([[1, 'beta']]);
    });
  });

  describe('in a list of another root', () => {
    interface Ticket {
      id: string;
      title: string;
    }
    const FIRST: Ticket = { id: 'a', title: 'Queued draft' };
    const SECOND: Ticket = { id: 'b', title: 'Waiting ticket' };
    const ROWS = {
      initial: [FIRST, SECOND],
      preview: [SECOND],
      cancelled: [FIRST, SECOND],
      verified: [{ ...FIRST, title: 'Verified draft' }, SECOND],
    };
    type RowsPhase = keyof typeof ROWS;

    for (const keyed of [false, true]) {
      itWithTransitions(
        `shows a later edit in ${keyed ? 'a keyed' : 'an unkeyed'} list after a preview that removed a row was cancelled`,
        () => {
          const bridge$ = pod<ReadonlyPod<Ticket[]> | null>(null);
          function Monitor() {
            const list$ = usePodValue(bridge$);
            if (list$ === null) {
              return null;
            }
            return (
              <ul>
                <Satellite.Each
                  pod={list$}
                  keyExtractor={keyed ? (ticket) => ticket.id : undefined}
                >
                  {(ticket$) => <li>{ticket$.title.get()}</li>}
                </Satellite.Each>
              </ul>
            );
          }
          const { preview, show } = renderPhases<RowsPhase>('initial', ({ phase }) => {
            const rows$ = useSyncedPod(ROWS[phase]);
            useLayoutEffect(() => {
              bridge$.set(rows$);
              // (A listener of the list besides the list on screen)
              return rows$.onChange(() => {})[0];
            }, [rows$]);
            if (phase === 'preview') {
              throw NEVER_READY;
            }
            return null;
          });
          const other = render(<Monitor />);

          preview('preview');
          show('cancelled');
          expect(other.container.textContent).toBe('Queued draftWaiting ticket');
          show('verified');

          expect(other.container.textContent).toBe('Verified draftWaiting ticket');
        },
      );
    }
  });

  describe('in a selector store', () => {
    interface Room {
      room: string;
      mode: string;
    }
    const active$ = pod<Room>({ room: 'dispatch', mode: 'push' });
    const preview$ = pod<Room>({ room: 'billing', mode: 'pull' });
    const selectActive = () => ({ ...active$.get() });
    const selectPreview = () => ({ ...preview$.get() });
    const isSameRoom = (next: Room, previous: Room) =>
      next.room === previous.room && next.mode === previous.mode;

    itWithTransitions(
      'keeps the selection on screen, by reference, when a preview with another selector is cancelled',
      () => {
        const connections: string[] = [];
        function Connection({ config }: { config: Room }) {
          useEffect(() => {
            connections.push(`connect ${config.room}`);
            return () => {
              connections.push(`disconnect ${config.room}`);
            };
          }, [config]);
          return <p>{config.room}</p>;
        }
        const { container, preview, show } = renderPhases<'initial' | 'preview' | 'cancelled'>(
          'initial',
          ({ phase }) => {
            const config = usePodValue(
              phase === 'preview' ? selectPreview : selectActive,
              isSameRoom,
            );
            if (phase === 'preview') {
              throw NEVER_READY;
            }
            return <Connection config={config} />;
          },
        );

        preview('preview');
        show('cancelled');
        expect(connections).toEqual(['connect dispatch']);
        act(() => active$.set({ room: 'support', mode: 'push' }));

        expect(container.textContent).toBe('support');
        expect(connections).toEqual(['connect dispatch', 'disconnect dispatch', 'connect support']);
      },
    );

    it('follows the selector a render switched to when React renders it twice (<StrictMode>)', () => {
      const { container, show } = renderPhases<'initial' | 'switched'>(
        'initial',
        ({ phase }) => {
          const config = usePodValue(
            phase === 'initial' ? selectActive : selectPreview,
            isSameRoom,
          );
          return <p>{config.room}</p>;
        },
        true,
      );

      show('switched');
      expect(container.textContent).toBe('billing');
      act(() => preview$.set({ room: 'archive', mode: 'pull' }));

      expect(container.textContent).toBe('archive');
    });

    itWithTransitions('reports under the label of the screen, not of a render that waits', () => {
      const inbound$ = pod(0);
      const reported: string[] = [];
      listenForDevToolsEvents((event) => reported.push(`${event.source}/${event.identify}`));
      const { container, preview, show } = renderPhases<'Mailbox' | 'Proposed' | 'Approved'>(
        'Mailbox',
        ({ phase }) => {
          const count = usePodValue(inbound$, { identify: phase });
          if (phase === 'Proposed') {
            throw NEVER_READY;
          }
          return (
            <p>
              {phase}:{count}
            </p>
          );
        },
      );

      preview('Proposed');
      act(() => inbound$.set(1));
      expect(container.textContent).toBe('Mailbox:1');
      show('Approved');
      act(() => inbound$.set(2));

      expect(container.textContent).toBe('Approved:2');
      expect(reported.filter((action) => action.startsWith('usePodValue/'))).toEqual([
        'usePodValue/Mailbox',
        'usePodValue/Approved',
      ]);
    });
  });
});
