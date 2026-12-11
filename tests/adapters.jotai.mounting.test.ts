import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms, type JotaiStore } from '../src/adapters/jotai';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** The values the requests carried, in the order the app reported them. */
const sentValues = (requests: Parameters<typeof sentEvents>[0]) =>
  sentEvents(requests).map((event) => event.value);

/**
 * A store that, as Jotai before 2.10.3 does, does not tell the listener being added of
 * what mounting the atom wrote, and tells it of every change after. Made from the
 * installed store, so the tests below show the same on every version.
 */
function createStoreThatHidesMountWrites(): JotaiStore {
  const store = createStore();
  const hidingStore: Pick<typeof store, 'get' | 'sub'> = {
    get: (atom) => store.get(atom),
    sub(atom, listener) {
      let mounting = true;
      const unsubscribe = store.sub(atom, () => {
        if (!mounting) {
          listener();
        }
      });
      mounting = false;
      return unsubscribe;
    },
  };
  return hidingStore;
}

describe('reportJotaiAtoms and mounting', () => {
  it('mounts each atom as it is connected, so its `onMount` runs then, even with no session', () => {
    captureRequests();
    const store = createStore();
    const mounted = vi.fn();
    const countAtom = atom(0);
    countAtom.onMount = mounted;
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));

    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('reports what an `onMount` writes as a change after the value it was connected with', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const statusAtom = atom('idle');
    statusAtom.onMount = (setStatus) => setStatus('listening');
    stops.push(reportJotaiAtoms(store, { Status: statusAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual(['idle', 'listening']);
  });

  it('reports what the `onMount` of an atom it reads writes, as a change of the derived atom', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const priceAtom = atom(2);
    priceAtom.onMount = (setPrice) => setPrice(5);
    const doubledAtom = atom((get) => get(priceAtom) * 2);
    stops.push(reportJotaiAtoms(store, { Doubled: doubledAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([4, 10]);
  });

  it('reports what mounting wrote once, also where the store does not announce it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreThatHidesMountWrites();
    const statusAtom = atom('idle');
    statusAtom.onMount = (setStatus) => setStatus('listening');
    stops.push(reportJotaiAtoms(store, { Status: statusAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual(['idle', 'listening']);
  });

  it('reports no change for a mount that wrote nothing, also where the store hides mount writes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStoreThatHidesMountWrites();
    const statusAtom = atom('idle');
    statusAtom.onMount = (setStatus) => setStatus('idle');
    const totalAtom = atom<number>(() => {
      throw new RangeError('no prices');
    });
    stops.push(reportJotaiAtoms(store, { Status: statusAtom, Total: totalAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      'idle',
      { __type: 'Error', value: 'RangeError: no prices' },
    ]);
  });

  it('keeps what a derived atom reads mounted until it is ended', () => {
    captureRequests();
    const store = createStore();
    const unmounted = vi.fn();
    const priceAtom = atom(2);
    priceAtom.onMount = () => unmounted;
    const doubledAtom = atom((get) => get(priceAtom) * 2);
    const stop = reportJotaiAtoms(store, { Doubled: doubledAtom });

    expect(unmounted).not.toHaveBeenCalled();
    stop();
    expect(unmounted).toHaveBeenCalledTimes(1);
  });
});
