import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * Jotai's React bindings write through `store.set`, which they look up at every call:
 * so a component that rendered before the store was reported names its writes too.
 */

type JotaiReact = typeof import('jotai/react');

/**
 * Jotai's React bindings, or nothing where the installed React cannot load them: they
 * import React's functions by name, which Node does not find in the CommonJS build of
 * React 16.8 and 17, which this suite runs on too. The adapter itself imports
 * `jotai/vanilla` alone.
 */
const jotaiReact = (await import('jotai/react').catch(() => undefined)) as JotaiReact | undefined;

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

/** The components of the tests, made with Jotai's React bindings. */
function createComponents({ useAtom, useAtomValue, useSetAtom }: JotaiReact) {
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

  return { Counter, CountShown };
}

if (jotaiReact === undefined) {
  it.skip(`reportJotaiAtoms and the writes of React components: Jotai's React bindings cannot be loaded with React ${React['version']}`, () => {});
} else {
  const { Provider } = jotaiReact;
  const { Counter, CountShown } = createComponents(jotaiReact);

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
}
