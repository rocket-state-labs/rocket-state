import React, { StrictMode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import {
  pod,
  persist,
  restorePods,
  type ComputedPod,
  type InstrumentationEvent,
  type PersistedPod,
  type Pod,
} from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { usePod, usePodValue, useSatellite } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/** In-memory synchronous storage (behaves like `localStorage`). */
function createMemoryStorage(initialEntries: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initialEntries));
  const storage = {
    getItem: (key: string): string | null => entries.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      entries.set(key, value);
    },
  };
  return { storage, entries };
}

describe('usePod()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('returns the same pod on every render and ignores the arguments of later renders', () => {
    const receivedPods: Array<Pod<number>> = [];
    function Counter({ start }: { start: number }) {
      const count$ = usePod(start);
      receivedPods.push(count$);
      return <span>{usePodValue(count$)}</span>;
    }
    const { container, rerender } = render(<Counter start={1} />);

    rerender(<Counter start={50} />);

    expect(container.textContent).toBe('1');
    expect(new Set(receivedPods).size).toBe(1);
  });

  it('gives every component instance its own isolated pod', () => {
    const podsByLabel = new Map<string, Pod<number>>();
    function Counter({ label }: { label: string }) {
      const count$ = usePod(0);
      podsByLabel.set(label, count$);
      return (
        <span>
          {label}={usePodValue(count$)}
        </span>
      );
    }
    const { container } = render(
      <div>
        <Counter label="left" />
        <Counter label="right" />
      </div>,
    );

    act(() => podsByLabel.get('left')?.set(5));

    expect(podsByLabel.get('left') === podsByLabel.get('right')).toBe(false);
    expect(container.textContent).toBe('left=5right=0');
  });

  it('exposes child pods for object values', () => {
    const receivedDrafts: Array<Pod<{ text: string }>> = [];
    function DraftEditor() {
      const localDraft$ = usePod({ text: '' });
      receivedDrafts.push(localDraft$);
      return <span>{usePodValue(localDraft$.text)}</span>;
    }
    const { container } = render(<DraftEditor />);

    act(() => receivedDrafts[0].text.set('Ready for launch'));

    expect(container.textContent).toBe('Ready for launch');
    expect(receivedDrafts[0].get()).toEqual({ text: 'Ready for launch' });
  });

  it('is not reset by a bare restorePods()', () => {
    const receivedPods: Array<Pod<string>> = [];
    function StatusLabel() {
      const status$ = usePod('idle');
      receivedPods.push(status$);
      return <span>{usePodValue(status$)}</span>;
    }
    const { container } = render(<StatusLabel />);
    act(() => receivedPods[0].set('launched'));

    act(() => restorePods());

    expect(container.textContent).toBe('launched');
  });

  it('is reset by restorePods({ only: [...] })', () => {
    const receivedPods: Array<Pod<string>> = [];
    function StatusLabel() {
      const status$ = usePod('idle');
      receivedPods.push(status$);
      return <span>{usePodValue(status$)}</span>;
    }
    const { container } = render(<StatusLabel />);
    act(() => receivedPods[0].set('launched'));

    act(() => restorePods({ only: [receivedPods[0]] }));

    expect(container.textContent).toBe('idle');
  });

  it('accepts a comparator as the second argument', () => {
    const receivedPods: Array<Pod<number>> = [];
    const changesByTenOrMore = (nextValue: number, previousValue: number) =>
      Math.abs(nextValue - previousValue) >= 10;
    function Altitude() {
      const altitude$ = usePod<number>(0, changesByTenOrMore);
      receivedPods.push(altitude$);
      return <span>{usePodValue(altitude$)}</span>;
    }
    const { container } = render(<Altitude />);

    act(() => receivedPods[0].set(5));
    expect(container.textContent).toBe('0');

    act(() => receivedPods[0].set(20));
    expect(container.textContent).toBe('20');
  });

  it('accepts an options object with identify and shouldUpdate', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const receivedPods: Array<Pod<number>> = [];
    function Altitude() {
      const altitude$ = usePod(0, {
        identify: 'Local altitude',
        shouldUpdate: (nextValue, previousValue) => nextValue > previousValue,
      });
      receivedPods.push(altitude$);
      return <span>{usePodValue(altitude$)}</span>;
    }
    const { container } = render(<Altitude />);

    act(() => receivedPods[0].set(100));
    act(() => receivedPods[0].set(50));

    expect(container.textContent).toBe('100');
    expect(events).toEqual([{ source: 'usePod', identify: 'Local altitude', value: 100 }]);
  });

  it('creates a computed pod when given a function', () => {
    const firstName$ = pod('Ada');
    const receivedPods: Array<ComputedPod<string>> = [];
    function Greeting() {
      const greeting$ = usePod(() => `Hello, ${firstName$.get()}!`);
      receivedPods.push(greeting$);
      return <span>{usePodValue(greeting$)}</span>;
    }
    const { container } = render(<Greeting />);
    expect(container.textContent).toBe('Hello, Ada!');

    act(() => firstName$.set('Grace'));

    expect(container.textContent).toBe('Hello, Grace!');
    expect(new Set(receivedPods).size).toBe(1);
  });

  it('supports the persist option and exposes isHydrated', () => {
    const { storage, entries } = createMemoryStorage({ draft: '{"text":"Saved draft"}' });
    const receivedPods: Array<PersistedPod<{ text: string }>> = [];
    function DraftEditor() {
      const localDraft$ = usePod({ text: '' }, { persist: persist({ key: 'draft', storage }) });
      receivedPods.push(localDraft$);
      const isHydrated = usePodValue(localDraft$.isHydrated);
      const text = usePodValue(localDraft$.text);
      return <span>{isHydrated ? text : 'loading'}</span>;
    }
    const { container } = render(<DraftEditor />);
    expect(container.textContent).toBe('Saved draft');

    act(() => receivedPods[0].text.set('Edited draft'));

    expect(container.textContent).toBe('Edited draft');
    expect(entries.get('draft')).toBe('{"text":"Edited draft"}');
  });
});

describe('useSatellite()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('runs after the component has mounted', () => {
    const observedLabels: Array<string | null | undefined> = [];
    function StatusLabel() {
      useSatellite(() => {
        observedLabels.push(document.querySelector('[data-role="status"]')?.textContent);
      });
      return <span data-role="status">ready</span>;
    }

    render(<StatusLabel />);

    expect(observedLabels).toEqual(['ready']);
  });

  it('re-runs when a pod it read changes', () => {
    const observedCounts: number[] = [];
    const count$ = pod(0);
    function CountLogger() {
      useSatellite(() => {
        observedCounts.push(count$.get());
      });
      return null;
    }
    render(<CountLogger />);

    act(() => count$.set(1));
    act(() => count$.set(2));

    expect(observedCounts).toEqual([0, 1, 2]);
  });

  it('uses the latest closure after the component re-renders with a new prop', () => {
    const observedMessages: string[] = [];
    const count$ = pod(0);
    function CountLogger({ prefix }: { prefix: string }) {
      useSatellite(() => {
        observedMessages.push(`${prefix} ${count$.get()}`);
      });
      return null;
    }
    const { rerender } = render(<CountLogger prefix="before" />);

    rerender(<CountLogger prefix="after" />);
    act(() => count$.set(1));

    expect(observedMessages).toEqual(['before 0', 'after 1']);
  });

  it('runs the returned cleanup before each re-run and on unmount', () => {
    const lifecycleLog: string[] = [];
    const count$ = pod(0);
    function CountLogger() {
      useSatellite(() => {
        const count = count$.get();
        lifecycleLog.push(`run ${count}`);
        return () => lifecycleLog.push(`cleanup ${count}`);
      });
      return null;
    }
    const { unmount } = render(<CountLogger />);

    act(() => count$.set(1));
    unmount();

    expect(lifecycleLog).toEqual(['run 0', 'cleanup 0', 'run 1', 'cleanup 1']);
  });

  it('disconnects on unmount, so later changes do not run it', () => {
    const observedCounts: number[] = [];
    const count$ = pod(0);
    function CountLogger() {
      useSatellite(() => {
        observedCounts.push(count$.get());
      });
      return null;
    }
    const { unmount } = render(<CountLogger />);

    unmount();
    count$.set(1);

    expect(observedCounts).toEqual([0]);
    expect(countSubscribers(count$)).toBe(0);
  });

  it('accepts { identify } and reports each run as a useSatellite event', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const count$ = pod(0);
    function CountLogger() {
      useSatellite(
        () => {
          count$.get();
        },
        { identify: 'Count logger' },
      );
      return null;
    }
    render(<CountLogger />);

    act(() => count$.set(1));

    expect(events).toEqual([
      { source: 'useSatellite', identify: 'Count logger', triggeredBy: [] },
      { source: 'useSatellite', identify: 'Count logger', triggeredBy: ['(unlabelled pod)'] },
    ]);
  });

  it('keeps exactly one live satellite inside <StrictMode>', () => {
    const observedCounts: number[] = [];
    const count$ = pod(0);
    function CountLogger() {
      useSatellite(() => {
        observedCounts.push(count$.get());
      });
      return null;
    }
    const { unmount } = render(
      <StrictMode>
        <CountLogger />
      </StrictMode>,
    );
    expect(countSubscribers(count$)).toBe(1);
    const runsAfterMount = observedCounts.length;

    act(() => count$.set(1));

    expect(observedCounts.length).toBe(runsAfterMount + 1);
    expect(observedCounts[observedCounts.length - 1]).toBe(1);

    unmount();
    expect(countSubscribers(count$)).toBe(0);
  });
});
