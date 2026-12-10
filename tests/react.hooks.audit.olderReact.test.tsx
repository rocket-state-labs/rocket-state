import React, { Suspense, useLayoutEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { useAsyncPod, useReducerPod, useSatellite, useSyncedPod } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * React 16.8 and 17 have no `useInsertionEffect`, so on them the function a commit
 * calls is written in a layout effect (`useCommittedRef`). This file runs that on
 * whatever React is installed, by hiding the hook.
 */
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('react') & { default?: typeof import('react') }
  >();
  // React 16 and 17 are CommonJS without named exports: everything is on `default`
  const react = { ...actual.default, ...actual, useInsertionEffect: undefined };
  return { ...react, default: react };
});

describe('the functions a commit calls, on a React without insertion effects', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('dispatches with the reducer of the latest render React committed', () => {
    let setStep: (step: number) => void = () => {};
    let counter$:
      | { peek(): number; dispatch(create: (type: { ADD: 'ADD' }) => { type: 'ADD' }): void }
      | undefined;
    function Counter() {
      const [step, setState] = useState(1);
      setStep = setState;
      counter$ = useReducerPod((count: number, _action: { type: 'ADD' }) => count + step, 0);
      return null;
    }
    render(<Counter />);

    act(() => setStep(10));
    act(() => counter$?.dispatch((type) => ({ type: type.ADD })));

    expect(counter$?.peek()).toBe(10);
  });

  it('runs a satellite of a child with the render of the commit that woke it', () => {
    const sent: unknown[] = [];
    const pulse$ = pod(0);
    function Child({
      revision$,
      workspace,
    }: {
      revision$: ReadonlyPod<number>;
      workspace: string;
    }) {
      useSatellite(() => {
        pulse$.get();
        const revision = revision$.get();
        if (revision > 0) {
          sent.push([revision, workspace]);
        }
      });
      return null;
    }
    let setWorkspace: (workspace: string) => void = () => {};
    function Owner() {
      const [workspace, setState] = useState('alpha');
      setWorkspace = setState;
      const revision$ = useSyncedPod(workspace === 'alpha' ? 0 : 1);
      return <Child revision$={revision$} workspace={workspace} />;
    }
    render(<Owner />);

    act(() => setWorkspace('beta'));

    expect(sent).toEqual([[1, 'beta']]);
  });
  it('runs a satellite, a reducer and a fetcher of the same component with the new render', () => {
    const log: unknown[] = [];
    let queue$: { peek(): unknown[] } | undefined;
    let setWorkspace: (workspace: string) => void = () => {};
    function Owner() {
      const [workspace, setState] = useState('alpha');
      setWorkspace = setState;
      const revision$ = useSyncedPod(workspace === 'alpha' ? 0 : 1);
      // (Every hook after the synced pod's: their layout effects come after its release)
      const ownQueue$ = useReducerPod(
        (entries: unknown[], action: { type: 'deliver'; revision: number }) => [
          ...entries,
          [action.revision, workspace],
        ],
        [],
      );
      queue$ = ownQueue$;
      const request$ = useAsyncPod(async (revision: number) => {
        log.push(['fetched', revision, workspace]);
        return workspace;
      });
      useSatellite(() => {
        const revision = revision$.get();
        if (revision > 0) {
          log.push(['sent', revision, workspace]);
          ownQueue$.dispatch((type) => ({ type: type.deliver, revision }));
          void request$.fetch(revision);
        }
      });
      return null;
    }
    render(<Owner />);

    act(() => setWorkspace('beta'));

    expect(log).toEqual([
      ['sent', 1, 'beta'],
      ['fetched', 1, 'beta'],
    ]);
    expect(queue$?.peek()).toEqual([[1, 'beta']]);
  });

  it('runs a satellite of a parent with the new render when a child mirrors the value', () => {
    const sent: unknown[] = [];
    const shared$ = pod<ReadonlyPod<number> | undefined>(undefined);
    function Mirror({ revision }: { revision: number }) {
      const revision$ = useSyncedPod(revision);
      useLayoutEffect(() => shared$.set(revision$), [revision$]);
      return null;
    }
    let setWorkspace: (workspace: string) => void = () => {};
    function Parent() {
      const [workspace, setState] = useState('alpha');
      setWorkspace = setState;
      useSatellite(() => {
        const revision = shared$.get()?.get();
        if (revision !== undefined && revision > 0) {
          sent.push([revision, workspace]);
        }
      });
      return <Mirror revision={workspace === 'alpha' ? 0 : 1} />;
    }
    render(<Parent />);

    act(() => setWorkspace('beta'));

    expect(sent).toEqual([[1, 'beta']]);
  });

  it.skipIf((React as { startTransition?: unknown }).startTransition === undefined)(
    'writes no function of a render that never committed, once that render is over',
    async () => {
      let counter$:
        | { peek(): number; dispatch(create: (type: { ADD: 'ADD' }) => { type: 'ADD' }): void }
        | undefined;
      let setStep: (step: number) => void = () => {};
      let setRevision: (revision: number) => void = () => {};
      function Counter({ step }: { step: number }) {
        counter$ = useReducerPod((count: number, _action: { type: 'ADD' }) => count + step, 0);
        if (step === 100) {
          throw new Promise<never>(() => {});
        }
        return null;
      }
      function Mirror() {
        const [revision, setState] = useState(0);
        setRevision = setState;
        const revision$ = useSyncedPod(revision);
        useSatellite(() => {
          revision$.get();
        });
        return null;
      }
      function App() {
        const [step, setState] = useState(1);
        setStep = setState;
        return (
          <>
            <Suspense fallback={null}>
              <Counter step={step} />
            </Suspense>
            <Mirror />
          </>
        );
      }
      render(<App />);
      const { startTransition } = React as unknown as { startTransition(work: () => void): void };

      act(() => startTransition(() => setStep(100)));
      await Promise.resolve();
      act(() => setRevision(1));
      act(() => counter$?.dispatch((type) => ({ type: type.ADD })));

      expect(counter$?.peek()).toBe(1);
    },
  );
});
