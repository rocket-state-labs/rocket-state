import React, { Suspense } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useMemo, useReducer, useState } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

/** Lets a test settle a promise a component suspended on. */
function createGate() {
  let open: () => void = () => {};
  let isOpen = false;
  const promise = new Promise<void>((resolve) => {
    open = () => {
      isOpen = true;
      resolve();
    };
  });
  return { promise, open, isOpen: () => isOpen };
}

type AsyncAct = (work: () => Promise<void>) => Promise<void>;

/**
 * Settles the promise a component suspended on, and lets React show what it waited for:
 * inside React's own `act` where it has one that awaits (18.3 on), and by a synchronous
 * `act` after the promise on React 16.8 to 18.2.
 */
async function settle(promise: Promise<void>): Promise<void> {
  const asyncAct = (React as unknown as { act?: AsyncAct }).act;
  if (asyncAct !== undefined) {
    await asyncAct(async () => {
      await promise;
    });
    return;
  }
  await promise;
  act(() => {});
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('a render React does not commit', () => {
  itWithTransitions('reports nothing of a transition that suspended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let setTab: (tab: string) => void = () => {};
    function Panel(props: { tab: string }) {
      if (props.tab === 'pending') {
        throw NEVER_READY;
      }
      return <p>{props.tab}</p>;
    }
    function Tabs() {
      const [tab, setState] = useState('live', { identify: 'Tab' });
      setTab = setState;
      return (
        <Suspense fallback={<p>loading</p>}>
          <Panel tab={tab} />
        </Suspense>
      );
    }
    const { container } = render(<Tabs />);
    act(() => startTransition?.(() => setTab('pending')));
    await untilSent();

    expect(container.textContent).toBe('live');
    expect(sentEvents(requests).map((event) => event.value)).toEqual(['live']);
  });

  itWithTransitions(
    'lists the actions of the render React commits, not those of one it threw away',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const gate = createGate();
      let dispatch: (step: number) => void = () => {};
      function Slow(props: { total: number }) {
        if (props.total >= 10 && !gate.isOpen()) {
          throw gate.promise;
        }
        return <p>{props.total}</p>;
      }
      function Total() {
        const [total, dispatchStep] = useReducer((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        dispatch = dispatchStep;
        return (
          <Suspense fallback={<p>loading</p>}>
            <Slow total={total} />
          </Suspense>
        );
      }
      const { container } = render(<Total />);
      // (The transition's render suspends, and React keeps what is on screen)
      act(() => startTransition?.(() => dispatch(10)));
      act(() => dispatch(1));
      const shownBeforeTheGate = container.textContent;
      gate.open();
      await settle(gate.promise);
      await untilSent();

      expect(shownBeforeTheGate).toBe('1');
      expect(container.textContent).toBe('11');
      expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
        { value: 0, action: undefined },
        { value: 1, action: 1 },
        { value: 11, action: { batched: [10, 1] } },
      ]);
    },
  );

  itWithTransitions(
    'lists none of the actions of a commit that changed nothing with a later one',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const gate = createGate();
      let dispatch: (step: number) => void = () => {};
      function Slow(props: { total: number }) {
        if (props.total >= 10 && !gate.isOpen()) {
          throw gate.promise;
        }
        return <p>{props.total}</p>;
      }
      function Total() {
        const [total, dispatchStep] = useReducer((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        dispatch = dispatchStep;
        return (
          <Suspense fallback={<p>loading</p>}>
            <Slow total={total} />
          </Suspense>
        );
      }
      render(<Total />);
      // (A commit that keeps what is on screen, and runs no effect)
      act(() => {
        dispatch(1);
        dispatch(-1);
      });
      // (A render React throws away, then one it commits)
      act(() => startTransition?.(() => dispatch(10)));
      act(() => dispatch(2));
      await untilSent();

      expect(sentEvents(requests).map(({ value, action }) => ({ value, action }))).toEqual([
        { value: 0, action: undefined },
        { value: 2, action: 2 },
      ]);
    },
  );

  it('reports a component that suspended as it mounts only once it commits', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const gate = createGate();
    function Profile() {
      const [name] = useState('Ada', { identify: 'Profile' });
      if (!gate.isOpen()) {
        throw gate.promise;
      }
      return <p>{name}</p>;
    }
    const { container } = render(
      <Suspense fallback={<p>loading</p>}>
        <Profile />
      </Suspense>,
    );
    await untilSent();
    const sentWhileSuspended = sentEvents(requests).length;
    gate.open();
    await settle(gate.promise);
    // (Where `act` awaits no promise, before React 18.3.1, the effect that reports runs in a
    // later task of React's than the commit, and how much later is the machine's business)
    await vi.waitFor(() => expect(sentEvents(requests)).not.toEqual([]), { interval: 2 });
    await untilSent();

    expect(sentWhileSuspended).toBe(0);
    expect(container.textContent).toBe('Ada');
    expect(sentEvents(requests).map((event) => event.value)).toEqual(['Ada']);
  });
});

describe('server rendering', () => {
  it('renders every hook with a label to a string, reporting nothing and throwing nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Cart() {
      const [items] = useState(['tea'], { identify: 'Cart items' });
      const [count] = useReducer((total: number, step: number) => total + step, 2, {
        identify: 'Count',
      });
      const total = useMemo(() => items.length + count, [items, count], { identify: 'Total' });
      return <p>{total}</p>;
    }
    const html = renderToString(<Cart />);
    await untilSent();

    expect(html).toContain('3');
    expect(sentEvents(requests)).toEqual([]);
  });
});
