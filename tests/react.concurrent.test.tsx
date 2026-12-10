import React, { Suspense, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import {
  Satellite,
  useAsyncPod,
  usePodValue,
  useReducerPod,
  useSatellite,
  useSyncedPod,
} from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

type Workspace = 'live' | 'pending';

/**
 * Renders `Panel` inside a `<Suspense>` boundary and hands back the function that
 * moves it to the `pending` workspace in a transition. A panel throws `NEVER_READY`
 * for that workspace, so React renders it and never commits it: the `live` one
 * stays on screen.
 */
function renderWorkspace(Panel: (props: { workspace: Workspace }) => React.ReactElement | null) {
  let setWorkspace: (workspace: Workspace) => void = () => {};
  function App() {
    const [workspace, setState] = useState<Workspace>('live');
    setWorkspace = setState;
    return (
      <Suspense fallback={<p>loading</p>}>
        <Panel workspace={workspace} />
      </Suspense>
    );
  }
  const result = render(<App />);
  return {
    ...result,
    openPending: () => act(() => startTransition?.(() => setWorkspace('pending'))),
    cancelPending: () => act(() => setWorkspace('live')),
  };
}

describe('a render React has not committed', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
    vi.restoreAllMocks();
  });

  describe('usePodValue()', () => {
    itWithTransitions('keeps the screen following the pods its own selector read', () => {
      const source$ = pod({ live: 'initial', pending: 'future' });
      const { container, openPending } = renderWorkspace(({ workspace }) => {
        const value = usePodValue(() => source$[workspace].get());
        if (workspace === 'pending') {
          throw NEVER_READY;
        }
        return <span>{value}</span>;
      });

      openPending();
      expect(container.textContent).toBe('initial');
      act(() => source$.live.set('updated'));

      expect(container.textContent).toBe('updated');
    });

    itWithTransitions(
      'keeps the equality function of the screen, whatever the waiting render passes',
      () => {
        const title$ = pod('Initial ticket');
        const pinWhileEditing = vi.fn(() => true);
        const { container, openPending, cancelPending } = renderWorkspace(({ workspace }) => {
          const title = usePodValue(title$, workspace === 'pending' ? pinWhileEditing : Object.is);
          if (workspace === 'pending') {
            throw NEVER_READY;
          }
          return <span>{title}</span>;
        });

        openPending();
        act(() => title$.set('Live ticket changed'));
        expect(container.textContent).toBe('Live ticket changed');

        cancelPending();
        expect(container.textContent).toBe('Live ticket changed');
      },
    );

    itWithTransitions('leaves nothing attached once the screen is unmounted', () => {
      const source$ = pod({ live: 'initial', pending: 'future' });
      const { openPending, unmount } = renderWorkspace(({ workspace }) => {
        const value = usePodValue(() => source$[workspace].get());
        if (workspace === 'pending') {
          throw NEVER_READY;
        }
        return <span>{value}</span>;
      });
      openPending();

      unmount();

      expect(countSubscribers(source$.live)).toBe(0);
      expect(countSubscribers(source$.pending)).toBe(0);
    });
  });

  describe('<Satellite>', () => {
    itWithTransitions('keeps the screen following the pods its render function read', () => {
      const source$ = pod({ live: 'initial', pending: 'future' });
      function Gate({ isPending }: { isPending: boolean }): null {
        if (isPending) {
          throw NEVER_READY;
        }
        return null;
      }
      const { container, openPending, unmount } = renderWorkspace(({ workspace }) => (
        <Satellite>
          {() => (
            <span>
              {source$[workspace].get()}
              <Gate isPending={workspace === 'pending'} />
            </span>
          )}
        </Satellite>
      ));

      openPending();
      act(() => source$.live.set('updated'));
      expect(container.textContent).toBe('updated');

      unmount();
      expect(countSubscribers(source$.live)).toBe(0);
      expect(countSubscribers(source$.pending)).toBe(0);
    });

    itWithTransitions('keeps a row that reads a pod outside its item following that pod', () => {
      const rows$ = pod([{ id: 'a', text: 'a' }]);
      const source$ = pod({ live: 'initial', pending: 'future' });
      function Gate({ isPending }: { isPending: boolean }): null {
        if (isPending) {
          throw NEVER_READY;
        }
        return null;
      }
      const { container, openPending } = renderWorkspace(({ workspace }) => (
        <Satellite.Each pod={rows$} keyExtractor={(row) => row.id}>
          {(row$) => (
            <span>
              {`${row$.text.get()}:${source$[workspace].get()}`}
              <Gate isPending={workspace === 'pending'} />
            </span>
          )}
        </Satellite.Each>
      ));

      openPending();
      act(() => source$.live.set('updated'));

      expect(container.textContent).toBe('a:updated');
    });

    it('lets go of a pod when a committed render no longer reads it', () => {
      const morning$ = pod('Good morning');
      const evening$ = pod('Good evening');
      function Greeting({ isEvening }: { isEvening: boolean }) {
        return <Satellite>{() => (isEvening ? evening$.get() : morning$.get())}</Satellite>;
      }
      const { container, rerender } = render(<Greeting isEvening={false} />);

      rerender(<Greeting isEvening={true} />);

      expect(container.textContent).toBe('Good evening');
      expect(countSubscribers(morning$)).toBe(0);
      expect(countSubscribers(evening$)).toBe(1);
    });
  });

  describe('the hooks that call a function later', () => {
    itWithTransitions('useReducerPod() dispatches with the reducer of the screen', () => {
      let counter$: { get(): number } | undefined;
      const { container, openPending } = renderWorkspace(({ workspace }) => {
        const pod$ = useReducerPod(
          (count: number, _action: { type: 'INCREMENT' }) =>
            count + (workspace === 'live' ? 1 : 100),
          0,
        );
        counter$ = pod$;
        if (workspace === 'pending') {
          throw NEVER_READY;
        }
        return (
          <button onClick={() => pod$.dispatch((type) => ({ type: type.INCREMENT }))}>add</button>
        );
      });

      openPending();
      act(() => container.querySelector('button')?.click());

      expect(counter$?.get()).toBe(1);
    });

    itWithTransitions('useAsyncPod() fetches with the fetcher of the screen', () => {
      const requests: Workspace[] = [];
      const { container, openPending } = renderWorkspace(({ workspace }) => {
        const report$ = useAsyncPod(async () => {
          requests.push(workspace);
          return workspace;
        });
        if (workspace === 'pending') {
          throw NEVER_READY;
        }
        return <button onClick={() => void report$.fetch()}>refresh</button>;
      });

      openPending();
      act(() => container.querySelector('button')?.click());

      expect(requests).toEqual(['live']);
    });

    itWithTransitions('useSatellite() runs the effect of the screen', () => {
      const pulse$ = pod(0);
      const sent: Array<{ workspace: Workspace; pulse: number }> = [];
      const { openPending } = renderWorkspace(({ workspace }) => {
        useSatellite(() => {
          const pulse = pulse$.get();
          if (pulse > 0) {
            sent.push({ workspace, pulse });
          }
        });
        if (workspace === 'pending') {
          throw NEVER_READY;
        }
        return <span>{workspace}</span>;
      });

      openPending();
      act(() => pulse$.set(1));

      expect(sent).toEqual([{ workspace: 'live', pulse: 1 }]);
    });
  });

  describe('useSyncedPod()', () => {
    interface Plan {
      label: string;
      revision: number;
    }
    const STARTER: Plan = { label: 'Starter', revision: 1 };
    const TRIAL: Plan = { label: 'Trial', revision: 2 };
    const isNewerRevision = (nextPlan: Plan, previousPlan: Plan): boolean =>
      nextPlan.revision > previousPlan.revision;

    itWithTransitions(
      'goes back to what is on screen when a preview is cancelled, whatever the comparator says',
      () => {
        let plan$: ReadonlyPod<Plan> | undefined;
        let setPlan: (plan: Plan) => void = () => {};
        const published: string[] = [];
        function Preview({ plan }: { plan: Plan }) {
          const synced$ = useSyncedPod(plan, isNewerRevision);
          plan$ = synced$;
          if (plan === TRIAL) {
            throw NEVER_READY;
          }
          return <span>{plan.label}</span>;
        }
        function App() {
          const [plan, setState] = useState(STARTER);
          setPlan = setState;
          return (
            <Suspense fallback={<p>loading</p>}>
              <Preview plan={plan} />
            </Suspense>
          );
        }
        const { container } = render(<App />);
        plan$?.onChange((plan) => published.push(plan.label));

        act(() => startTransition?.(() => setPlan(TRIAL)));
        expect(container.textContent).toBe('Starter');
        // The cancelled preview is replaced by a render with what was on screen
        act(() => setPlan({ ...STARTER }));
        act(() => setPlan(STARTER));

        expect(plan$?.peek().label).toBe('Starter');
        // Nobody is told anything: the pod holds what it held when they last looked
        expect(published).toEqual([]);
      },
    );

    itWithTransitions(
      'reports to DevTools what React committed, and nothing of a preview that was cancelled',
      () => {
        const reported: unknown[] = [];
        listenForDevToolsEvents((event) => reported.push((event.value as Plan).label));
        let setPlan: (plan: Plan) => void = () => {};
        const APPROVED: Plan = { label: 'Approved', revision: 3 };
        function Preview({ plan }: { plan: Plan }) {
          useSyncedPod(plan, { identify: 'Plan' });
          if (plan === TRIAL) {
            throw NEVER_READY;
          }
          return <span>{plan.label}</span>;
        }
        function App() {
          const [plan, setState] = useState(STARTER);
          setPlan = setState;
          return (
            <Suspense fallback={<p>loading</p>}>
              <Preview plan={plan} />
            </Suspense>
          );
        }
        render(<App />);

        act(() => startTransition?.(() => setPlan(TRIAL)));
        expect(reported).toEqual([]);
        act(() => setPlan({ ...STARTER }));
        act(() => setPlan(APPROVED));

        expect(reported).not.toContain('Trial');
        expect(reported[reported.length - 1]).toBe('Approved');
      },
    );

    for (const ending of [
      'is cancelled',
      'is still waiting when its component unmounts',
    ] as const) {
      itWithTransitions(
        `gives the pods of a list's rows back their rows when a preview that removed one ${ending}`,
        () => {
          interface Ticket {
            id: string;
            text: string;
          }
          const FIRST: Ticket = { id: 'a', text: 'First draft' };
          const SECOND: Ticket = { id: 'b', text: 'Second draft' };
          const BOTH = [FIRST, SECOND];
          const WITHOUT_FIRST = [SECOND];
          let tickets$: ReadonlyPod<Ticket[]> | undefined;
          let setTickets: (tickets: Ticket[]) => void = () => {};
          function Editor({ tickets }: { tickets: Ticket[] }) {
            tickets$ = useSyncedPod(tickets);
            if (tickets === WITHOUT_FIRST) {
              throw NEVER_READY;
            }
            return <span>{tickets.map((ticket) => ticket.text).join(', ')}</span>;
          }
          function App() {
            const [tickets, setState] = useState(BOTH);
            setTickets = setState;
            return (
              <Suspense fallback={<p>loading</p>}>
                <Editor tickets={tickets} />
              </Suspense>
            );
          }
          const { container, unmount } = render(<App />);
          const list$ = tickets$ as ReadonlyPod<Ticket[]>;
          const heldFirst$ = list$[0];
          const heldSecond$ = list$[1];
          const heard: string[] = [];
          heldFirst$.text.onChange((text) => heard.push(text));

          act(() => startTransition?.(() => setTickets(WITHOUT_FIRST)));
          expect(container.textContent).toBe('First draft, Second draft');
          expect(heldFirst$.peek()).toBeUndefined();
          if (ending !== 'is cancelled') {
            unmount();
            expect(heldFirst$.peek()).toBe(FIRST);
            expect(heldSecond$.peek()).toBe(SECOND);
            expect(heard).toEqual([]);
            return;
          }
          // (An update that is not a transition takes the place of the one that waits)
          act(() => setTickets([...BOTH]));

          expect(heldFirst$.peek()).toBe(FIRST);
          expect(heldSecond$.peek()).toBe(SECOND);
          expect(list$[0]).toBe(heldFirst$);
          expect(list$[1]).toBe(heldSecond$);
          expect(heard).toEqual([]);

          // A save that React commits reaches the pod that was held all along
          act(() => setTickets([{ id: 'a', text: 'Saved from editor' }, SECOND]));
          expect(container.textContent).toBe('Saved from editor, Second draft');
          expect(heldFirst$.text.peek()).toBe('Saved from editor');
          expect(heard).toEqual(['Saved from editor']);
        },
      );
    }

    /**
     * A list on screen, and a preview of another list that never commits. `duringPreview`
     * is called by the render of the preview, with the pod it has written.
     */
    function renderListPreview<Row>(
      committedRows: Row[],
      previewRows: Row[],
      duringPreview: (rows$: ReadonlyPod<Row[]>) => void = () => {},
    ) {
      let rows$: ReadonlyPod<Row[]> | undefined;
      let setRows: (rows: Row[]) => void = () => {};
      function Editor({ rows }: { rows: Row[] }) {
        const synced$ = useSyncedPod(rows);
        rows$ = synced$;
        if (rows === previewRows) {
          duringPreview(synced$);
          throw NEVER_READY;
        }
        return <span>{rows.length}</span>;
      }
      function App() {
        const [rows, setState] = useState(committedRows);
        setRows = setState;
        return (
          <Suspense fallback={<p>loading</p>}>
            <Editor rows={rows} />
          </Suspense>
        );
      }
      render(<App />);
      return {
        rows$: rows$ as ReadonlyPod<Row[]>,
        openPreview: () => act(() => startTransition?.(() => setRows(previewRows))),
        // (An update that is not a transition takes the place of the one that waits)
        cancelPreview: () => act(() => setRows([...committedRows])),
      };
    }

    itWithTransitions(
      'lets go of a pod that was made for a row only a cancelled preview had',
      () => {
        let previewRow$: { peek(): unknown } | undefined;
        const { rows$, openPreview, cancelPreview } = renderListPreview(
          [{ id: 'a' }],
          [{ id: 'a' }, { id: 'b' }],
          (list$) => {
            previewRow$ = list$[1];
          },
        );

        openPreview();
        expect(previewRow$?.peek()).toEqual({ id: 'b' });
        cancelPreview();

        expect(rows$.peek()).toEqual([{ id: 'a' }]);
        expect(previewRow$?.peek()).toBeUndefined();
      },
    );

    itWithTransitions(
      'gives a row its own pod back, not one that was made for its position during the preview',
      () => {
        const SECOND = { id: 'b' };
        let madeDuringPreview$: { peek(): unknown } | undefined;
        const { rows$, openPreview, cancelPreview } = renderListPreview(
          [{ id: 'a' }, SECOND],
          [],
          (list$) => {
            // The preview has no rows: this pod waits for a second one
            madeDuringPreview$ = list$[1];
          },
        );
        const heldSecond$ = rows$[1];

        openPreview();
        expect(heldSecond$.peek()).toBeUndefined();
        cancelPreview();

        expect(heldSecond$.peek()).toBe(SECOND);
        expect(rows$[1]).toBe(heldSecond$);
        expect(madeDuringPreview$?.peek()).toBeUndefined();
      },
    );

    itWithTransitions(
      'keeps a pod waiting for a row the list does not have yet, when a preview that had it is cancelled',
      () => {
        const { rows$, openPreview, cancelPreview } = renderListPreview(
          [{ id: 'a' }],
          [{ id: 'a' }, { id: 'b' }],
        );
        // Asked for before the list reaches it
        const waiting$ = rows$[1];
        expect(waiting$.peek()).toBeUndefined();

        openPreview();
        expect(waiting$.peek()).toEqual({ id: 'b' });
        cancelPreview();

        expect(waiting$.peek()).toBeUndefined();
        expect(rows$[1]).toBe(waiting$);
      },
    );

    itWithTransitions(
      'gives the pods of the rows of a group back when a preview that removed the group is cancelled',
      () => {
        const ROW = { id: 'r1' };
        const { rows$, openPreview, cancelPreview } = renderListPreview(
          [{ name: 'Inbox', rows: [ROW] }],
          [],
        );
        const heldRow$ = rows$[0].rows[0];

        openPreview();
        expect(heldRow$.peek()).toBeUndefined();
        cancelPreview();

        expect(heldRow$.peek()).toBe(ROW);
        expect(rows$[0].rows[0]).toBe(heldRow$);
      },
    );

    itWithTransitions('tells nobody of a value whose render was never committed', () => {
      let plan$: ReadonlyPod<Plan> | undefined;
      let setPlan: (plan: Plan) => void = () => {};
      const published: string[] = [];
      function Preview({ plan }: { plan: Plan }) {
        plan$ = useSyncedPod(plan);
        if (plan === TRIAL) {
          throw NEVER_READY;
        }
        return <span>{plan.label}</span>;
      }
      function App() {
        const [plan, setState] = useState(STARTER);
        setPlan = setState;
        return (
          <Suspense fallback={<p>loading</p>}>
            <Preview plan={plan} />
          </Suspense>
        );
      }
      const { unmount } = render(<App />);
      plan$?.onChange((plan) => published.push(plan.label));
      act(() => startTransition?.(() => setPlan(TRIAL)));

      unmount();

      expect(plan$?.peek()).toBe(STARTER);
      expect(published).toEqual([]);
    });
  });
});
