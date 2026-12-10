import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { restorePods, type InstrumentationEvent, type ReducerPod } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { useReducerPod, usePodValue } from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { act, cleanup, render } from './helpers/reactHarness';

interface CounterState {
  count: number;
  label: string;
}

type CounterAction = { type: 'add' } | { type: 'rename'; label: string };

function createCounterReducer(step: number) {
  return (state: CounterState, action: CounterAction): CounterState => {
    if (action.type === 'add') {
      return { ...state, count: state.count + step };
    }
    return { ...state, label: action.label };
  };
}

describe('useReducerPod()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('returns the same reducer pod on every render', () => {
    const receivedPods: Array<ReducerPod<CounterState, CounterAction>> = [];
    function Counter({ step }: { step: number }) {
      const counter$ = useReducerPod(createCounterReducer(step), { count: 0, label: 'a' });
      receivedPods.push(counter$);
      return <span>{usePodValue(counter$.count)}</span>;
    }
    const { rerender } = render(<Counter step={1} />);

    rerender(<Counter step={2} />);

    expect(receivedPods).toHaveLength(2);
    expect(receivedPods[0]).toBe(receivedPods[1]);
  });

  it('changes state through dispatch() and re-renders the component that reads it', () => {
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    function Counter() {
      const counter$ = useReducerPod(createCounterReducer(1), { count: 0, label: 'a' });
      counterPod = counter$;
      return <span>{usePodValue(counter$.count)}</span>;
    }
    const { container } = render(<Counter />);

    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    expect(container.textContent).toBe('1');
  });

  it('runs the reducer of the latest render, so it can read current props', () => {
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    function Counter({ step }: { step: number }) {
      const counter$ = useReducerPod(createCounterReducer(step), { count: 0, label: 'a' });
      counterPod = counter$;
      return <span>{usePodValue(counter$.count)}</span>;
    }
    const { container, rerender } = render(<Counter step={1} />);
    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    rerender(<Counter step={10} />);
    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    expect(container.textContent).toBe('11');
  });

  it('reads the initial state once and ignores the one of later renders', () => {
    function Counter({ start }: { start: number }) {
      const counter$ = useReducerPod(createCounterReducer(1), { count: start, label: 'a' });
      return <span>{usePodValue(counter$.count)}</span>;
    }
    const { container, rerender } = render(<Counter start={5} />);

    rerender(<Counter start={50} />);

    expect(container.textContent).toBe('5');
  });

  it('wakes only the readers of the fields a dispatch changed', () => {
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    let labelRenderCount = 0;
    function Label({ counter$ }: { counter$: ReducerPod<CounterState, CounterAction> }) {
      labelRenderCount += 1;
      return <b>{usePodValue(counter$.label)}</b>;
    }
    const MemoLabel = React.memo(Label);
    function Counter() {
      const counter$ = useReducerPod(createCounterReducer(1), { count: 0, label: 'a' });
      counterPod = counter$;
      return <MemoLabel counter$={counter$} />;
    }
    render(<Counter />);

    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    expect(labelRenderCount).toBe(1);
  });

  it('calls the middleware given on the first render', () => {
    const observeDispatch = vi.fn();
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    function Counter() {
      counterPod = useReducerPod(
        createCounterReducer(1),
        { count: 0, label: 'a' },
        { middleware: [observeDispatch] },
      );
      return null;
    }
    render(<Counter />);

    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    expect(observeDispatch).toHaveBeenCalledWith(
      { type: 'add' },
      { count: 0, label: 'a' },
      { count: 1, label: 'a' },
    );
  });

  it('is not reset by a bare restorePods(), and is reset when listed in only', () => {
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    function Counter() {
      const counter$ = useReducerPod(createCounterReducer(1), { count: 0, label: 'a' });
      counterPod = counter$;
      return <span>{usePodValue(counter$.count)}</span>;
    }
    const { container } = render(<Counter />);
    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    act(() => restorePods());
    expect(container.textContent).toBe('1');

    act(() => restorePods({ only: counterPod === undefined ? [] : [counterPod] }));
    expect(container.textContent).toBe('0');
  });

  it('reports each dispatch to DevTools under the name of the hook', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    let counterPod: ReducerPod<CounterState, CounterAction> | undefined;
    function Counter() {
      counterPod = useReducerPod(
        createCounterReducer(1),
        { count: 0, label: 'a' },
        { identify: 'Counter' },
      );
      return null;
    }
    render(<Counter />);

    act(() => counterPod?.dispatch((type) => ({ type: type.add })));

    expect(events).toEqual([
      {
        source: 'useReducerPod',
        identify: 'Counter',
        value: { count: 1, label: 'a' },
        action: { type: 'add' },
      },
    ]);
  });

  it('reports nothing with devtools: false, or without identify', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const pods: Array<ReducerPod<CounterState, CounterAction>> = [];
    function Counter() {
      pods[0] = useReducerPod(
        createCounterReducer(1),
        { count: 0, label: 'a' },
        { identify: 'Silenced', devtools: false },
      );
      pods[1] = useReducerPod(createCounterReducer(1), { count: 0, label: 'a' });
      return null;
    }
    render(<Counter />);

    act(() => pods.forEach((counter$) => counter$.dispatch((type) => ({ type: type.add }))));

    expect(events).toEqual([]);
  });
});
