import { describe, it, expect, vi, afterEach } from 'vitest';
import { observable, onBecomeObserved, onBecomeUnobserved, runInAction } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * Two stores reported under one label, as one store made twice is: the one that does not
 * hold the label goes on being watched while the session is on, so that its next change
 * takes the label back.
 */

const stops: Array<() => void> = [];

/** A cart whose watching is told: `started` as it is first observed, `stopped` as no more. */
function createCart(owner: string) {
  const cart = observable({ owner, items: [] as string[] });
  const events: string[] = [];
  stops.push(
    onBecomeObserved(cart, 'items', () => events.push('started')),
    onBecomeUnobserved(cart, 'items', () => events.push('stopped')),
  );
  return { cart, events };
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reportMobxObservable, when another report under its label holds it', () => {
  it('keeps watching the store while the session is on, and takes the label back at its change', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createCart('first');
    const second = createCart('second');
    stops.push(reportMobxObservable(first.cart, { identify: 'Cart' }));
    stops.push(reportMobxObservable(second.cart, { identify: 'Cart' }));
    runInAction(() => first.cart.items.push('tea'));
    await untilSent();

    expect(first.events).toEqual(['started']);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { owner: 'first', items: [] },
      { owner: 'second', items: [] },
      { owner: 'first', items: ['tea'] },
    ]);
    expect(requests[0].batch.state).toEqual({ Cart: { owner: 'first', items: ['tea'] } });
  });

  it('lets go of the store at its first change after the session ended, and reports nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createCart('first');
    const second = createCart('second');
    stops.push(reportMobxObservable(first.cart, { identify: 'Cart' }));
    stops.push(reportMobxObservable(second.cart, { identify: 'Cart' }));
    await untilSent();
    rocketStateMcp.disable();
    runInAction(() => first.cart.items.push('tea'));
    runInAction(() => first.cart.items.push('jam'));

    expect(first.events).toEqual(['started', 'stopped']);
    expect(sentEvents(requests)).toHaveLength(2);
  });

  it('takes the label back at a change made while the next session is on, if it changed nothing between', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createCart('first');
    stops.push(reportMobxObservable(first.cart, { identify: 'Cart' }));
    stops.push(reportMobxObservable(createCart('second').cart, { identify: 'Cart' }));
    rocketStateMcp.disable();
    rocketStateMcp.enable();
    runInAction(() => first.cart.items.push('tea'));
    await untilSent();

    const values = sentEvents(requests).map((event) => event.value);
    expect(values[values.length - 1]).toEqual({ owner: 'first', items: ['tea'] });
  });
});
