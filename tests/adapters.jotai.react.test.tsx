import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { Provider, useAtom, useAtomValue, useSetAtom } from 'jotai/react';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * Jotai's React bindings write through `store.set`, which they look up at every call:
 * so a component that rendered before the store was reported names its writes too.
 */

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  cleanup();
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

const countAtom = atom(0);
const resetAtom = atom(null, (_get, set) => set(countAtom, 0));

function Counter() {
  const [count, setCount] = useAtom(countAtom);
  const reset = useSetAtom(resetAtom);
  return (
    <>
      <button type="button" id="add" onClick={() => setCount((value) => value + 1)}>
        {count}
      </button>
      <button type="button" id="reset" onClick={() => reset()}>
        reset
      </button>
    </>
  );
}

function CountShown() {
  return <output>{useAtomValue(countAtom)}</output>;
}

describe('reportJotaiAtoms and the writes of React components', () => {
  it('names the writes of `useAtom` and `useSetAtom` of components that rendered before it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const { container } = render(
      <Provider store={store}>
        <Counter />
        <CountShown />
      </Provider>,
    );
    stops.push(reportJotaiAtoms(store, { Count: countAtom }, { actions: { Reset: resetAtom } }));

    act(() => container.querySelector<HTMLButtonElement>('#add')?.click());
    act(() => container.querySelector<HTMLButtonElement>('#reset')?.click());
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [0, undefined],
      [1, { type: 'Count' }],
      [0, { type: 'Reset' }],
    ]);
    expect(container.querySelector('output')?.textContent).toBe('0');
  });
});
