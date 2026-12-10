import React, { memo, StrictMode, useEffect, useLayoutEffect, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { restorePods, satellite, type InstrumentationEvent, type ReadonlyPod } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { Satellite, usePod, usePodValue, useSatellite, useSyncedPod } from '../src/react';
import { act, cleanup, ErrorBoundary, render, silenceErrorReports } from './helpers/reactHarness';

interface User {
  id: number;
  name: string;
  age: number;
}

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;

describe('useSyncedPod()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('the pod it returns', () => {
    it('is the same pod on every render', () => {
      const receivedPods: Array<ReadonlyPod<boolean>> = [];
      function Profile({ decision }: { decision: boolean }) {
        receivedPods.push(useSyncedPod(decision));
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(receivedPods).toHaveLength(2);
      expect(receivedPods[1]).toBe(receivedPods[0]);
    });

    it('is read-only, because React owns the value', () => {
      let decision$: ReadonlyPod<boolean> | undefined;
      function Profile() {
        decision$ = useSyncedPod(true);
        return null;
      }
      render(<Profile />);

      expect((decision$ as { set?: unknown }).set).toBeUndefined();
      expect((decision$ as { hydrate?: unknown }).hydrate).toBeUndefined();
    });

    it('is left alone by a bare restorePods()', () => {
      let decision$: ReadonlyPod<boolean> | undefined;
      function Profile({ decision }: { decision: boolean }) {
        decision$ = useSyncedPod(decision);
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);
      rerender(<Profile decision={true} />);

      restorePods();

      expect(decision$?.peek()).toBe(true);
    });
  });

  describe('reading in the same render', () => {
    it('holds the new value in the very render that received it', () => {
      const reads: Array<{ decision: boolean; podValue: boolean }> = [];
      function Profile({ decision }: { decision: boolean }) {
        const decision$ = useSyncedPod(decision);
        reads.push({ decision, podValue: decision$.peek() });
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);
      rerender(<Profile decision={false} />);

      expect(reads).toEqual([
        { decision: false, podValue: false },
        { decision: true, podValue: true },
        { decision: false, podValue: false },
      ]);
    });

    it('shows the new value in a child rendered in the same pass, with one render', () => {
      let childRenderCount = 0;
      function Child({ decision$ }: { decision$: ReadonlyPod<boolean> }) {
        childRenderCount += 1;
        return <span>{String(usePodValue(decision$))}</span>;
      }
      function Profile({ decision }: { decision: boolean }) {
        return <Child decision$={useSyncedPod(decision)} />;
      }
      const { container, rerender } = render(<Profile decision={false} />);
      expect(childRenderCount).toBe(1);

      rerender(<Profile decision={true} />);

      expect(container.textContent).toBe('true');
      expect(childRenderCount).toBe(2);
    });

    it('shows the new value in a <Satellite> rendered in the same pass, with one render', () => {
      let satelliteRenderCount = 0;
      function Profile({ decision }: { decision: boolean }) {
        const decision$ = useSyncedPod(decision);
        return (
          <Satellite>
            {() => {
              satelliteRenderCount += 1;
              return String(decision$.get());
            }}
          </Satellite>
        );
      }
      const { container, rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(container.textContent).toBe('true');
      expect(satelliteRenderCount).toBe(2);
    });

    it('brings a computed pod derived from it up to date in the same render', () => {
      const reads: string[] = [];
      function Profile({ decision }: { decision: boolean }) {
        const decision$ = useSyncedPod(decision);
        const label$ = usePod(() => (decision$.get() ? 'on' : 'off'));
        reads.push(label$.peek());
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(reads).toEqual(['off', 'on']);
    });
  });

  describe('components outside the render pass', () => {
    it('re-renders a memoized subscriber once, in the same commit', () => {
      let subscriberRenderCount = 0;
      const Subscriber = memo(function Subscriber({
        decision$,
      }: {
        decision$: ReadonlyPod<boolean>;
      }) {
        subscriberRenderCount += 1;
        return <span>{String(usePodValue(decision$))}</span>;
      });
      function Profile({ decision }: { decision: boolean }) {
        return <Subscriber decision$={useSyncedPod(decision)} />;
      }
      const { container, rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(container.textContent).toBe('true');
      expect(subscriberRenderCount).toBe(2);
    });

    it('never updates another component while React is rendering (no React warning)', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const Subscriber = memo(function Subscriber({
        decision$,
      }: {
        decision$: ReadonlyPod<boolean>;
      }) {
        return <span>{String(usePodValue(decision$))}</span>;
      });
      // React reports this mistake once per rendering component name, so the owner
      // has a name no other test uses
      function OwnerWatchedForRenderPhaseUpdates({ decision }: { decision: boolean }) {
        const decision$ = useSyncedPod(decision);
        return (
          <p>
            <Subscriber decision$={decision$} />
            <Satellite>{() => String(decision$.get())}</Satellite>
          </p>
        );
      }
      const { container, rerender } = render(
        <OwnerWatchedForRenderPhaseUpdates decision={false} />,
      );

      rerender(<OwnerWatchedForRenderPhaseUpdates decision={true} />);

      expect(container.textContent).toBe('truetrue');
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('corrects a component that rendered before the hook in the same pass', () => {
      const shared: { decision$?: ReadonlyPod<boolean> } = {};
      // These components find the pod through `shared`, an object React knows nothing
      // about. The React Compiler assumes such a value never changes, so they opt out
      function EarlierSibling() {
        'use no memo';
        return <i>{String(usePodValue(() => shared.decision$?.get()))}</i>;
      }
      function Owner({ decision }: { decision: boolean }) {
        shared.decision$ = useSyncedPod(decision);
        return null;
      }
      function App({ decision }: { decision: boolean }) {
        'use no memo';
        return (
          <p>
            <EarlierSibling />
            <Owner decision={decision} />
          </p>
        );
      }
      const { container, rerender } = render(<App decision={false} />);
      // The sibling's first render ran before the pod existed; this one subscribes it
      rerender(<App decision={false} />);
      expect(container.textContent).toBe('false');

      rerender(<App decision={true} />);

      expect(container.textContent).toBe('true');
    });

    it('does not wake anyone when the value did not change', () => {
      let subscriberRenderCount = 0;
      const receivedValues: boolean[] = [];
      const Subscriber = memo(function Subscriber({
        decision$,
      }: {
        decision$: ReadonlyPod<boolean>;
      }) {
        subscriberRenderCount += 1;
        return <span>{String(usePodValue(decision$))}</span>;
      });
      function Profile({ decision, unrelated }: { decision: boolean; unrelated: number }) {
        const decision$ = useSyncedPod(decision);
        useEffect(() => decision$.onChange((value) => receivedValues.push(value))[0], [decision$]);
        return (
          <p data-unrelated={unrelated}>
            <Subscriber decision$={decision$} />
          </p>
        );
      }
      const { rerender } = render(<Profile decision={true} unrelated={1} />);

      rerender(<Profile decision={true} unrelated={2} />);

      expect(subscriberRenderCount).toBe(1);
      expect(receivedValues).toEqual([]);
    });
  });

  describe('satellites and listeners', () => {
    it('runs them after render, in the commit, before any passive effect', () => {
      const log: string[] = [];
      let decision$: ReadonlyPod<boolean> | undefined;
      function LastChild({ decision }: { decision: boolean }) {
        // A child's effects run before its parent's, so these bracket the commit phases
        useLayoutEffect(() => {
          log.push(`layout effect ${decision}`);
        });
        useEffect(() => {
          log.push(`passive effect ${decision}`);
        });
        log.push(`last child rendered ${decision}`);
        return null;
      }
      function Profile({ decision }: { decision: boolean }) {
        decision$ = useSyncedPod(decision);
        log.push(`owner rendered ${decision}`);
        return <LastChild decision={decision} />;
      }
      const { rerender } = render(<Profile decision={false} />);
      decision$?.onChange((value) => log.push(`listener ${value}`));
      log.length = 0;

      rerender(<Profile decision={true} />);

      expect(log).toEqual([
        'owner rendered true',
        'last child rendered true',
        'layout effect true',
        'listener true',
        'passive effect true',
      ]);
    });

    it('runs a satellite once per changed value', () => {
      const observedValues: number[] = [];
      function Profile({ score }: { score: number }) {
        const score$ = useSyncedPod(score);
        useSatellite(() => {
          observedValues.push(score$.get());
        });
        return null;
      }
      const { rerender } = render(<Profile score={1} />);

      rerender(<Profile score={2} />);
      rerender(<Profile score={2} />);
      rerender(<Profile score={3} />);

      expect(observedValues).toEqual([1, 2, 3]);
    });

    it('passes the previous value to an onChange listener', () => {
      const changes: Array<[number, number]> = [];
      let score$: ReadonlyPod<number> | undefined;
      function Profile({ score }: { score: number }) {
        score$ = useSyncedPod(score);
        return null;
      }
      const { rerender } = render(<Profile score={1} />);
      score$?.onChange((value, previousValue) => changes.push([value, previousValue]));

      rerender(<Profile score={5} />);

      expect(changes).toEqual([[5, 1]]);
    });

    it('goes back to the value React last committed when the render that changed it never commits', () => {
      const shared: { score$?: ReadonlyPod<number> } = {};
      const Outside = memo(function Outside({ score$ }: { score$: ReadonlyPod<number> }) {
        return <i>{usePodValue(score$)}</i>;
      });
      function Owner({ score, shouldFail }: { score: number; shouldFail: boolean }) {
        shared.score$ = useSyncedPod(score);
        if (shouldFail) {
          throw new Error('render failed');
        }
        return null;
      }
      function App({ score, shouldFail }: { score: number; shouldFail: boolean }) {
        // `shared` is filled during another component's render, which the React
        // Compiler cannot see: it would keep the first result, so this component opts out
        'use no memo';
        return (
          <p>
            {shared.score$ !== undefined && <Outside score$={shared.score$} />}
            <ErrorBoundary>
              <Owner score={score} shouldFail={shouldFail} />
            </ErrorBoundary>
          </p>
        );
      }
      const { container, rerender } = render(<App score={1} shouldFail={false} />);
      rerender(<App score={1} shouldFail={false} />);
      expect(container.textContent).toBe('1');

      silenceErrorReports(() => {
        rerender(<App score={2} shouldFail={true} />);
      });

      // The render with 2 failed, and its component is gone: 2 was never on screen
      expect(shared.score$?.peek()).toBe(1);
      expect(container.textContent).toBe('1Caught: render failed');
    });
  });

  describe('errors', () => {
    it('surfaces a satellite that throws while reacting in the error boundary of its owner', () => {
      let score$: ReadonlyPod<number> | undefined;
      function Profile({ score }: { score: number }) {
        score$ = useSyncedPod(score);
        return <span>{score}</span>;
      }
      const { container, rerender } = render(
        <ErrorBoundary>
          <Profile score={1} />
        </ErrorBoundary>,
      );
      const [disconnect] = satellite(() => {
        if ((score$ as ReadonlyPod<number>).get() === 2) {
          throw new Error('satellite failed');
        }
      });

      silenceErrorReports(() => {
        rerender(
          <ErrorBoundary>
            <Profile score={2} />
          </ErrorBoundary>,
        );
      });
      disconnect();

      expect(container.textContent).toBe('Caught: satellite failed');
    });
  });

  describe('values', () => {
    it('stores a function as a value instead of calling it', () => {
      const firstCallback = vi.fn();
      const secondCallback = vi.fn();
      const reads: Array<() => void> = [];
      function Profile({ onTrack }: { onTrack: () => void }) {
        const onTrack$ = useSyncedPod(onTrack);
        reads.push(onTrack$.peek());
        return null;
      }
      const { rerender } = render(<Profile onTrack={firstCallback} />);

      rerender(<Profile onTrack={secondCallback} />);

      expect(reads).toEqual([firstCallback, secondCallback]);
      expect(firstCallback).not.toHaveBeenCalled();
      expect(secondCallback).not.toHaveBeenCalled();
    });

    it('re-renders only the readers of the fields that changed inside an object', () => {
      const renderCounts = { name: 0, age: 0 };
      const Name = memo(function Name({ user$ }: { user$: ReadonlyPod<User> }) {
        renderCounts.name += 1;
        return <b>{usePodValue(user$.name)}</b>;
      });
      const Age = memo(function Age({ user$ }: { user$: ReadonlyPod<User> }) {
        renderCounts.age += 1;
        return <i>{usePodValue(user$.age)}</i>;
      });
      function Profile({ user }: { user: User }) {
        const user$ = useSyncedPod(user);
        return (
          <p>
            <Name user$={user$} />
            <Age user$={user$} />
          </p>
        );
      }
      const { container, rerender } = render(<Profile user={{ id: 1, name: 'Ada', age: 36 }} />);

      rerender(<Profile user={{ id: 1, name: 'Ada', age: 37 }} />);

      expect(container.textContent).toBe('Ada37');
      expect(renderCounts).toEqual({ name: 1, age: 2 });
    });
  });

  describe('options', () => {
    it('accepts a comparator that can refuse a new value', () => {
      const reads: User[] = [];
      function Profile({ user }: { user: User }) {
        const user$ = useSyncedPod(
          user,
          (nextUser, previousUser) => nextUser.id !== previousUser.id,
        );
        reads.push(user$.peek());
        return null;
      }
      const ada: User = { id: 1, name: 'Ada', age: 36 };
      const grace: User = { id: 2, name: 'Grace', age: 45 };
      const { rerender } = render(<Profile user={ada} />);

      rerender(<Profile user={{ ...ada }} />);
      rerender(<Profile user={grace} />);

      expect(reads).toEqual([ada, ada, grace]);
      expect(reads[1]).toBe(ada);
    });

    it('never asks the comparator about an identical value', () => {
      const shouldUpdate = vi.fn(() => true);
      function Profile({ score }: { score: number }) {
        useSyncedPod(score, shouldUpdate);
        return null;
      }
      const { rerender } = render(<Profile score={1} />);

      rerender(<Profile score={1} />);

      expect(shouldUpdate).not.toHaveBeenCalled();
    });

    it('uses the comparator of the latest render', () => {
      const reads: number[] = [];
      function Profile({ score, isFrozen }: { score: number; isFrozen: boolean }) {
        const score$ = useSyncedPod(score, { shouldUpdate: () => !isFrozen });
        reads.push(score$.peek());
        return null;
      }
      const { rerender } = render(<Profile score={1} isFrozen={true} />);

      rerender(<Profile score={2} isFrozen={true} />);
      rerender(<Profile score={3} isFrozen={false} />);

      expect(reads).toEqual([1, 1, 3]);
    });

    it('reports a labelled pod to DevTools on every change', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      function Profile({ decision }: { decision: boolean }) {
        useSyncedPod(decision, { identify: 'Flag: new profile' });
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(events).toEqual([
        { source: 'useSyncedPod', identify: 'Flag: new profile', value: true },
      ]);
    });

    it('applies a comparator and an identify label together', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      function Profile({ altitude }: { altitude: number }) {
        useSyncedPod(altitude, {
          identify: 'Peak altitude',
          shouldUpdate: (nextAltitude, previousAltitude) => nextAltitude > previousAltitude,
        });
        return null;
      }
      const { rerender } = render(<Profile altitude={10} />);

      rerender(<Profile altitude={100} />);
      rerender(<Profile altitude={50} />);

      expect(events).toEqual([{ source: 'useSyncedPod', identify: 'Peak altitude', value: 100 }]);
    });

    it('reports nothing for an unlabelled pod', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      function Profile({ decision }: { decision: boolean }) {
        useSyncedPod(decision);
        return null;
      }
      const { rerender } = render(<Profile decision={false} />);

      rerender(<Profile decision={true} />);

      expect(events).toEqual([]);
    });
  });

  describe('a reset through restorePods({ only })', () => {
    /** A component that mirrors `count`, and a reader elsewhere on the page. */
    function renderMirror(count: number) {
      let count$: ReadonlyPod<number> | undefined;
      function Counter({ count, tick }: { count: number; tick: number }) {
        count$ = useSyncedPod(count);
        return <span data-tick={tick}>{count$.get()}</span>;
      }
      function Reader() {
        return <b>{usePodValue(count$!)}</b>;
      }
      const page = (value: number, tick: number) => (
        <>
          <Counter count={value} tick={tick} />
          <Reader />
        </>
      );
      const screen = render(page(count, 0));
      return { ...screen, page, readPod: () => count$! };
    }

    it('is undone by the next render that commits, which puts the value React holds back', () => {
      const { container, rerender, page, readPod } = renderMirror(1);
      rerender(page(2, 0));
      act(() => restorePods({ only: [readPod()] }));
      expect(readPod().peek()).toBe(1);

      rerender(page(2, 1));

      expect(readPod().peek()).toBe(2);
      expect(container.textContent).toBe('22');
    });

    it('is shown to readers until that render, which tells them of the value of React', () => {
      const { container, rerender, page, readPod } = renderMirror(1);
      rerender(page(2, 0));
      act(() => restorePods({ only: [readPod()] }));
      expect(container.querySelector('b')?.textContent).toBe('1');

      rerender(page(2, 1));

      expect(container.textContent).toBe('22');
    });

    it('lets the pod follow a new value of React after it', () => {
      const { container, rerender, page, readPod } = renderMirror(1);
      rerender(page(2, 0));
      act(() => restorePods({ only: [readPod()] }));

      rerender(page(3, 1));

      expect(readPod().peek()).toBe(3);
      expect(container.textContent).toBe('33');
    });
  });

  describe('React rendering modes', () => {
    it('follows state owned by another hook, set from an event', () => {
      let setDecision: (decision: boolean) => void = () => {};
      function useFlag(): boolean {
        const [decision, setDecisionState] = useState(false);
        setDecision = setDecisionState;
        return decision;
      }
      const Subscriber = memo(function Subscriber({
        decision$,
      }: {
        decision$: ReadonlyPod<boolean>;
      }) {
        return <span>{String(usePodValue(decision$))}</span>;
      });
      function Profile() {
        const decision = useFlag();
        const decision$ = useSyncedPod(decision);
        return (
          <p>
            {String(decision)}/<Subscriber decision$={decision$} />
          </p>
        );
      }
      const { container } = render(<Profile />);

      act(() => setDecision(true));

      expect(container.textContent).toBe('true/true');
    });

    it('works under <StrictMode>, reacting once per change', () => {
      const observedValues: number[] = [];
      let score$: ReadonlyPod<number> | undefined;
      function Profile({ score }: { score: number }) {
        score$ = useSyncedPod(score);
        return <span>{usePodValue(score$)}</span>;
      }
      const { container, rerender } = render(
        <StrictMode>
          <Profile score={1} />
        </StrictMode>,
      );
      const [disconnect] = satellite(() => {
        observedValues.push((score$ as ReadonlyPod<number>).get());
      });

      rerender(
        <StrictMode>
          <Profile score={2} />
        </StrictMode>,
      );
      disconnect();

      expect(container.textContent).toBe('2');
      expect(observedValues).toEqual([1, 2]);
    });

    it.skipIf(startTransition === undefined)(
      'stays consistent when the value changes inside a transition',
      () => {
        let setScore: (score: number) => void = () => {};
        const observedValues: number[] = [];
        const Subscriber = memo(function Subscriber({ score$ }: { score$: ReadonlyPod<number> }) {
          return <span>{usePodValue(score$)}</span>;
        });
        function Profile() {
          const [score, setScoreState] = useState(1);
          setScore = setScoreState;
          const score$ = useSyncedPod(score);
          useSatellite(() => {
            observedValues.push(score$.get());
          });
          return (
            <p>
              {score}/<Subscriber score$={score$} />
            </p>
          );
        }
        const { container } = render(<Profile />);

        act(() => startTransition?.(() => setScore(2)));

        expect(container.textContent).toBe('2/2');
        expect(observedValues).toEqual([1, 2]);
      },
    );

    it('renders on a server without touching layout effects', () => {
      vi.stubGlobal('window', undefined);
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      function Profile({ decision }: { decision: boolean }) {
        const decision$ = useSyncedPod(decision);
        return <span>{String(decision$.peek())}</span>;
      }

      const html = renderToString(<Profile decision={true} />);

      expect(html).toContain('true');
      expect(consoleError).not.toHaveBeenCalled();
    });
  });
});
