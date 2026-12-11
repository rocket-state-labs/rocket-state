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
