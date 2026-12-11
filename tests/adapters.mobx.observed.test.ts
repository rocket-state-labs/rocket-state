import { describe, it, expect, afterEach } from 'vitest';
import { observable, onBecomeObserved, onBecomeUnobserved, runInAction } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests } from './helpers/mcpRequests';

/** What every test connected or started, ended in `afterEach`. */
const stops: Array<() => void> = [];

/**
 * A store that starts loading its prices as they are first observed and stops when
 * nothing observes them any more, as a lazy store of the app's would.
 */
function createLazyStore() {
  const store = observable({ prices: [] as number[], status: 'idle' });
  const events: string[] = [];
  stops.push(
    onBecomeObserved(store, 'prices', () => events.push('started')),
    onBecomeUnobserved(store, 'prices', () => events.push('stopped')),
  );
  return { store, events };
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
});

describe('reportMobxObservable and a store that starts work as it is observed', () => {
  it('starts it as a session asks what the store holds', () => {
    captureRequests();
    const { store, events } = createLazyStore();
    stops.push(reportMobxObservable(store, { identify: 'Prices' }));

    expect(events).toEqual([]);
    rocketStateMcp.enable();
    expect(events).toEqual(['started']);
  });

  it('stops it at the first change after the session ended', () => {
    captureRequests();
    rocketStateMcp.enable();
    const { store, events } = createLazyStore();
    stops.push(reportMobxObservable(store, { identify: 'Prices' }));
    rocketStateMcp.disable();

    expect(events).toEqual(['started']);
    runInAction(() => {
      store.status = 'done';
    });
    expect(events).toEqual(['started', 'stopped']);
  });

  it('stops it when the function it returned is called', () => {
    captureRequests();
    rocketStateMcp.enable();
    const { store, events } = createLazyStore();
    const stopReporting = reportMobxObservable(store, { identify: 'Prices' });
    stopReporting();

    expect(events).toEqual(['started', 'stopped']);
  });

  it('never starts it when it is omitted', () => {
    captureRequests();
    rocketStateMcp.enable();
    const { store, events } = createLazyStore();
    stops.push(reportMobxObservable(store, { identify: 'Prices', omit: ['prices'] }));

    expect(events).toEqual([]);
  });
});
