import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, type InstrumentationEvent } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { usePod, usePodValue } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

interface Selection {
  ids: number[];
}

function hasSameIds(nextSelection: Selection, previousSelection: Selection): boolean {
  return nextSelection.ids.join() === previousSelection.ids.join();
}

describe('hook options are independent: an equality check and a label can be given together', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('applies isEqual and identify together in usePodValue()', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const selection$ = pod<Selection>({ ids: [1] }, { identify: 'Selection' });
    let renderCount = 0;
    function SelectionLabel() {
      renderCount += 1;
      const selection = usePodValue(selection$, {
        isEqual: hasSameIds,
        identify: 'Selection label',
      });
      return <span>{selection.ids.join()}</span>;
    }
    const { container } = render(<SelectionLabel />);

    act(() => selection$.set({ ids: [1] }));
    expect(renderCount).toBe(1);

    act(() => selection$.set({ ids: [1, 2] }));

    expect(container.textContent).toBe('1,2');
    expect(renderCount).toBe(2);
    expect(events.filter((event) => event.source === 'usePodValue')).toEqual([
      {
        source: 'usePodValue',
        identify: 'Selection label',
        value: { ids: [1, 2] },
        triggeredBy: ['Selection'],
      },
    ]);
  });

  it('applies shouldUpdate and identify together on a computed usePod()', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const temperature$ = pod(20.1);
    function Thermometer() {
      const roundedTemperature$ = usePod(() => Math.round(temperature$.get()), {
        identify: 'Rounded temperature',
        shouldUpdate: (nextValue, previousValue) => Math.abs(nextValue - previousValue) >= 2,
      });
      return <span>{usePodValue(roundedTemperature$)}</span>;
    }
    const { container } = render(<Thermometer />);

    act(() => temperature$.set(21.2));
    expect(container.textContent).toBe('20');

    act(() => temperature$.set(25));

    expect(container.textContent).toBe('25');
    expect(events).toEqual([
      { source: 'usePod', identify: 'Rounded temperature', value: 20, triggeredBy: [] },
      {
        source: 'usePod',
        identify: 'Rounded temperature',
        value: 25,
        triggeredBy: ['(unlabelled pod)'],
      },
    ]);
  });
});
