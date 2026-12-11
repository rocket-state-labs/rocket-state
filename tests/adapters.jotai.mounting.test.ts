import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms, type JotaiStore } from '../src/adapters/jotai';
import { labelsAndEndings } from './helpers/labelEndings';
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

/** What a call threw, as the errors it holds: Jotai hands one on as it is, or in an `AggregateError`. */
function errorsThrownBy(call: () => unknown): unknown[] {
  try {
    call();
  } catch (error) {
    return error instanceof AggregateError ? error.errors : [error];
  }
  return [];
}

/** An atom whose `onMount` throws the first time it runs, and counts every time it runs. */
function createAtomThatFailsToMountOnce() {
  const failingAtom = atom(0);
  const onMount = vi.fn(() => {
    if (onMount.mock.calls.length === 1) {
      throw new Error('the socket is closed');
    }
  });
  failingAtom.onMount = onMount;
  return { failingAtom, onMount };
}

describe('reportJotaiAtoms and an `onMount` that throws', () => {
  it('unmounts the atom whose `onMount` threw, which mounts again when it is next used', () => {
    captureRequests();
    const store = createStore();
    const { failingAtom, onMount } = createAtomThatFailsToMountOnce();

    expect(errorsThrownBy(() => reportJotaiAtoms(store, { Socket: failingAtom }))).toHaveLength(1);
    expect(onMount).toHaveBeenCalledTimes(1);
    store.sub(failingAtom, () => {})();
    expect(onMount).toHaveBeenCalledTimes(2);
  });

  it('unmounts what a derived atom reads when the `onMount` of one of them threw', () => {
    captureRequests();
    const store = createStore();
    const { failingAtom, onMount } = createAtomThatFailsToMountOnce();
    const unmounted = vi.fn();
    const priceAtom = atom(2);
    priceAtom.onMount = () => unmounted;
    const totalAtom = atom((get) => get(priceAtom) + get(failingAtom));

    expect(errorsThrownBy(() => reportJotaiAtoms(store, { Total: totalAtom }))).toHaveLength(1);
    expect(unmounted).toHaveBeenCalledTimes(1);
    store.sub(totalAtom, () => {})();
    expect(onMount).toHaveBeenCalledTimes(2);
  });

  it('reports nothing more of the atom whose `onMount` threw', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const { failingAtom } = createAtomThatFailsToMountOnce();
    errorsThrownBy(() => reportJotaiAtoms(store, { Socket: failingAtom }));
    store.set(failingAtom, 1);
    store.sub(failingAtom, () => {})();
    store.set(failingAtom, 2);
    await untilSent();

    // (Connected before it was mounted, it is ended with the call)
    expect(labelsAndEndings(requests)).toEqual(['Socket', 'Socket ended']);
    expect(sentValues(requests)[0]).toBe(0);
  });

  it('hands on the error of the `onMount`, not one an `onUnmount` throws as it is undone', () => {
    captureRequests();
    const store = createStore();
    const { failingAtom } = createAtomThatFailsToMountOnce();
    const priceAtom = atom(2);
    priceAtom.onMount = () => () => {
      throw new Error('the price feed is gone');
    };
    const totalAtom = atom((get) => get(priceAtom) + get(failingAtom));

    const errors = errorsThrownBy(() => reportJotaiAtoms(store, { Total: totalAtom }));
    expect(errors.map((error) => (error as Error).message)).toEqual(['the socket is closed']);
  });

  it('ends every atom of the call when the `onUnmount` of one of them throws as it is ended', () => {
    captureRequests();
    const store = createStore();
    const { failingAtom, onMount } = createAtomThatFailsToMountOnce();
    const priceAtom = atom(2);
    priceAtom.onMount = () => () => {
      throw new Error('the price feed is gone');
    };

    const errors = errorsThrownBy(() =>
      reportJotaiAtoms(store, { Price: priceAtom, Socket: failingAtom }),
    );
    expect(errors.map((error) => (error as Error).message)).toEqual(['the socket is closed']);
    store.sub(failingAtom, () => {})();
    expect(onMount).toHaveBeenCalledTimes(2);
  });
});

describe('the function reportJotaiAtoms returns, when an `onUnmount` of the app throws', () => {
  it('ends every atom all the same, and hands on the first error', () => {
    captureRequests();
    const store = createStore();
    const priceAtom = atom(2);
    priceAtom.onMount = () => () => {
      throw new Error('the price feed is gone');
    };
    const unmountedStock = vi.fn();
    const stockAtom = atom(5);
    stockAtom.onMount = () => unmountedStock;
    const stop = reportJotaiAtoms(store, { Price: priceAtom, Stock: stockAtom });

    // (Jotai hands the error on as it is, or gathered with others in an `AggregateError`)
    expect(stop).toThrow();
    expect(unmountedStock).toHaveBeenCalledTimes(1);
  });
});

describe('reportJotaiAtoms and a derived atom that makes a new object at every read', () => {
  it('reports no change as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const priceAtom = atom(2);
    const quoteAtom = atom((get) => ({ price: get(priceAtom) }));
    const offerAtom = atom((get) => ({ quote: get(quoteAtom) }));
    stops.push(reportJotaiAtoms(store, { Quote: quoteAtom, Offer: offerAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([{ price: 2 }, { quote: { price: 2 } }]);
  });

  it('reports one change when what it reads changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const priceAtom = atom(2);
    const quoteAtom = atom((get) => ({ price: get(priceAtom) }));
    stops.push(reportJotaiAtoms(store, { Quote: quoteAtom }));
    store.set(priceAtom, 3);
    await untilSent();

    expect(sentValues(requests)).toEqual([{ price: 2 }, { price: 3 }]);
  });
});
