import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { origin, pod, restorePods, type InstrumentationEvent } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { useAsyncPod, usePod, useReducerPod, useSatellite } from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { act, cleanup, render } from './helpers/reactHarness';

/** `source/identify` and the origin of every report that carries state, in order. */
function recordWrites(): Array<[string, string | undefined]> {
  const writes: Array<[string, string | undefined]> = [];
  listenForDevToolsEvents((event: InstrumentationEvent) => {
    if (event.source !== 'useSatellite') {
      writes.push([`${event.source}/${event.identify}`, event.origin]);
    }
  });
  return writes;
}

describe('origin() with the React hooks', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('is reported for a write to a usePod() pod', () => {
    const writes = recordWrites();
    function Draft() {
      const draft$ = usePod({ text: '' }, { identify: 'Draft' });
      return (
        <button type="button" onClick={() => draft$.text.set('typed', origin('TypeButton'))}>
          Type
        </button>
      );
    }
    const { container } = render(<Draft />);

    act(() => container.querySelector('button')?.click());

    expect(writes).toEqual([['usePod/Draft', 'TypeButton']]);
  });

  it('is reported for a dispatch to a useReducerPod() pod', () => {
    const writes = recordWrites();
    function Counter() {
      const count$ = useReducerPod(
        (count: number, action: { type: 'ADD' }) => (action.type === 'ADD' ? count + 1 : count),
        0,
        { identify: 'Clicks' },
      );
      return (
        <button
          type="button"
          onClick={() => count$.dispatch((type) => ({ type: type.ADD }), origin('AddButton'))}
        >
          Add
        </button>
      );
    }
    const { container } = render(<Counter />);

    act(() => container.querySelector('button')?.click());

    expect(writes).toEqual([['useReducerPod/Clicks', 'AddButton']]);
  });

  it('is reported for a fetch of a useAsyncPod() pod', () => {
    const writes = recordWrites();
    function Posts() {
      const posts$ = useAsyncPod((userId: string) => new Promise<string>(() => userId), {
        identify: 'Posts',
      });
      return (
        <button type="button" onClick={() => void posts$.fetch('ada', origin('LoadButton'))}>
          Load
        </button>
      );
    }
    const { container } = render(<Posts />);

    act(() => container.querySelector('button')?.click());

    expect(writes).toEqual([['useAsyncPod/Posts', 'LoadButton']]);
  });

  it('names a labelled useSatellite() as the origin of the writes it makes', () => {
    const writes = recordWrites();
    const count$ = pod(1, { identify: 'Count' });
    const double$ = pod(0, { identify: 'Double' });
    function Doubler() {
      useSatellite(() => double$.set(count$.get() * 2), { identify: 'Keep double' });
      return null;
    }
    render(<Doubler />);

    act(() => count$.set(4));

    expect(writes).toEqual([
      ['pod/Double', 'useSatellite/Keep double'],
      ['pod/Count', undefined],
      ['pod/Double', 'useSatellite/Keep double'],
    ]);
  });
});
