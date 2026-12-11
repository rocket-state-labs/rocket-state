import React, { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useActorRef, useMachine, useSelector } from '@xstate/react';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateActor, xstateInspector } from '../src/adapters/xstate';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';
import { checkoutMachine, reportsOf } from './adapters.xstate.helpers';

/**
 * `true` from React 18 on, whose StrictMode runs every effect, its cleanup and the effect
 * again as a component mounts. (In brackets: the build shortens a property named `version`)
 */
const remountsInStrictMode = Number(React['version'].split('.')[0]) >= 18;

/** What a test sends to the component's actor from outside it. */
let sendToCheckout: (event: { type: 'ADD' }) => void = () => {};

afterEach(async () => {
  cleanup();
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** A component that makes its actor with `useActorRef` and reports it in an effect. */
function Checkout() {
  const checkoutRef = useActorRef(checkoutMachine);
  useEffect(() => reportXStateActor(checkoutRef, { identify: 'Checkout' }), [checkoutRef]);
  sendToCheckout = checkoutRef.send;
  const items = useSelector(checkoutRef, (snapshot) => snapshot.context.items);
  return <p>{items}</p>;
}

/** The kinds of report each event was: `connect`, an event type, or `ended`. */
function kindsOf(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map((event) => {
    if ('ended' in event) {
      return 'ended';
    }
    return (event.action as { type?: string } | undefined)?.type ?? 'connect';
  });
}

describe('reportXStateActor in a component, with @xstate/react', () => {
  it('reports the actor once per change while mounted, and ends its label at unmount', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { unmount, container } = render(<Checkout />);
    act(() => sendToCheckout({ type: 'ADD' }));
    unmount();
    await untilSent();

    expect(container.textContent).toBe('');
    expect(kindsOf(requests)).toEqual([
      'connect',
      'ADD',
      // (`@xstate/react` stops the actor at unmount, its child first)
      'xstate.stop',
      'xstate.stop',
      'ended',
    ]);
    expect(reportsOf(requests)[1].value.context).toMatchObject({ items: 2 });
  });

  it('reports once per change under StrictMode, which mounts the effect twice', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { unmount } = render(
      <React.StrictMode>
        <Checkout />
      </React.StrictMode>,
    );
    await untilSent();
    const mounting = kindsOf(requests);
    act(() => sendToCheckout({ type: 'ADD' }));
    act(() => sendToCheckout({ type: 'ADD' }));
    await untilSent();
    const whileMounted = kindsOf(requests).slice(mounting.length);
    unmount();
    await untilSent();

    // (StrictMode runs the effects, their cleanups, and the effects again: the actor is
    // stopped and started again, the report ended and connected again)
    expect(mounting).toEqual(
      remountsInStrictMode
        ? ['connect', 'xstate.stop', 'xstate.stop', 'ended', 'connect']
        : ['connect'],
    );
    expect(whileMounted).toEqual(['ADD', 'ADD']);
    expect(reportsOf(requests).slice(-2)[0]?.value.context).toMatchObject({ items: 3 });
    expect(kindsOf(requests).slice(-1)[0]).toBe('ended');
  });
});

describe('xstateInspector handed to useMachine', () => {
  it('reports the actor the component uses, once per change, under StrictMode', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Checkout' });
    function InspectedCheckout() {
      const [snapshot, send] = useMachine(checkoutMachine, { inspect });
      sendToCheckout = send;
      return <p>{snapshot.context.items}</p>;
    }
    const { container } = render(
      <React.StrictMode>
        <InspectedCheckout />
      </React.StrictMode>,
    );
    await untilSent();
    const mounting = kindsOf(requests);
    act(() => sendToCheckout({ type: 'ADD' }));
    await untilSent();
    inspect.stopReporting();

    expect(container.textContent).toBe('2');
    // (StrictMode stops the actor and starts the same one again: each is an event of it)
    expect(mounting).toEqual(
      remountsInStrictMode
        ? ['connect', 'xstate.stop', 'xstate.stop', 'xstate.init', 'xstate.init']
        : ['connect'],
    );
    expect(kindsOf(requests).slice(mounting.length)).toEqual(['ADD']);
    expect(reportsOf(requests).slice(-1)[0]?.value).toMatchObject({
      status: 'active',
      context: { items: 2 },
    });
  });
});
