import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../../src/adapters';
import { captureRequests, sentEvents, untilSent } from './mcpRequests';
import { act, cleanup, render } from './reactHarness';

/**
 * The pattern React's StrictMode makes of a store made in a `useState` initializer: the
 * initializer runs twice, two stores are made and reported under one label, and React
 * keeps one of them (React 19 the first, React 18 the second). Whichever it keeps, the
 * store the component uses is the one that changes, and the server shows it. Each
 * adapter's test file describes its library's store with `describeStoreMadeInState`.
 */

/** A counter store, made and reported under the label `Counter`, as the component uses it. */
export interface CounterStore {
  increase(): void;
}

/** What a test connected, ended in `afterEach`: a store maker adds its stops here. */
export const strictModeStops: Array<() => void> = [];

/**
 * `true` where StrictMode runs a `useState` initializer twice: React 18 and later. (Read
 * with a string: `version` is an internal name of the engine, which the run with the short
 * names shortens wherever it is written as a property)
 */
const makesStoresTwice = Number(React['version'].split('.')[0]) >= 18;

/** The count a report shows: a state that is the count itself, or its `count`. */
function countOf(value: unknown): unknown {
  return typeof value === 'number' ? value : (value as { count: number }).count;
}

/**
 * Renders, under StrictMode, a component that makes its store in a `useState`
 * initializer. Returns the stores the initializer made, and the one the component uses.
 */
function renderCounter(makeStore: () => CounterStore) {
  const madeStores: CounterStore[] = [];
  const used: { store?: CounterStore } = {};
  function Counter() {
    const [store] = React.useState(() => {
      const madeStore = makeStore();
      madeStores.push(madeStore);
      return madeStore;
    });
    React.useEffect(() => {
      used.store = store;
    }, [store]);
    return null;
  }
  render(
    <React.StrictMode>
      <Counter />
    </React.StrictMode>,
  );
  return { madeStores, usedStore: used.store! };
}

/**
 * The tests of one library's store made in a `useState` initializer under StrictMode.
 * `createMaker` is called once per test, and returns the function the initializer calls.
 * `watchesWithNoSession`: whether the store hears of its changes while no session is on
 * (a MobX store does not, and takes no label back then).
 */
export function describeStoreMadeInState(
  library: string,
  createMaker: () => () => CounterStore,
  watchesWithNoSession = true,
): void {
  describe(`a ${library} store made in a \`useState\` initializer under StrictMode`, () => {
    afterEach(() => {
      cleanup();
      strictModeStops.splice(0).forEach((stop) => stop());
      rocketStateMcp.disable();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('is shown as it changes: the store the component uses takes the label', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { madeStores, usedStore } = renderCounter(createMaker());
      act(() => usedStore.increase());
      await untilSent();

      expect(madeStores.length).toBe(makesStoresTwice ? 2 : madeStores.length);
      const events = sentEvents(requests);
      expect(countOf(events[events.length - 1].value)).toBe(1);
      // A session that starts now is told what the label shows
      rocketStateMcp.disable();
      rocketStateMcp.enable();
      await untilSent();
      expect(countOf(requests[requests.length - 1].batch.state?.Counter)).toBe(1);
    });

    it.skipIf(!watchesWithNoSession)(
      'is what a session that starts after its change is told',
      async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const requests = captureRequests();
        const { usedStore } = renderCounter(createMaker());
        act(() => usedStore.increase());
        await untilSent();
        rocketStateMcp.enable();
        await untilSent();

        expect(countOf(requests[0].batch.state?.Counter)).toBe(1);
      },
    );
  });
}
