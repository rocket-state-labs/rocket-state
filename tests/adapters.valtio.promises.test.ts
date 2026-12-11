import { describe, it, expect, vi, afterEach } from 'vitest';
import { proxy, snapshot, subscribe } from 'valtio/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import {
  reportValtioProxyWith,
  type ValtioSnapshot,
} from '../src/adapters/valtio/reportValtioProxyWith';
import { isValtio1Between, valtioMajor } from './adapters.valtio.release';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * What the adapter reports of a promise the state holds: Valtio 1 and Valtio 2 put one in a
 * snapshot differently, and so do releases of Valtio 1.
 */

/**
 * Valtio 1.7.3 to 1.10.0 put a promise in a snapshot as a property that is not
 * enumerable, so the value it was fulfilled with is in no JSON of the snapshot (Valtio's
 * own `JSON.stringify(snapshot(state))` leaves it out too).
 */
const hidesFulfilledPromises = isValtio1Between('1.7.3', '1.10.0');

/**
 * Valtio 1.10.1 to 1.13 put a promise in a snapshot as an enumerable property that asks
 * the adapter's reader, which gives a rejected one its reason. (Before 1.7.3 Valtio reads
 * it itself, by throwing, and the property is not enumerable)
 */
const showsRejectedPromises = isValtio1Between('1.10.1', '1.13.2');

/** Lets Valtio tell its subscribers of the mutations made so far, then sends. */
const afterThisTurn = untilSent;

/** Lets a promise the state holds settle, Valtio hear of it, and the report leave. */
const afterSettling = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** A search whose results are a promise the test fulfils or rejects when it chooses. */
function createSearch(): {
  search: { query: string; results: Promise<string[]> };
  fulfil: (results: string[]) => void;
  reject: (reason: Error) => void;
} {
  let fulfil: (results: string[]) => void = () => {};
  let reject: (reason: Error) => void = () => {};
  const results = new Promise<string[]>((resolve, rejectPromise) => {
    fulfil = resolve;
    reject = rejectPromise;
  });
  // (Valtio 2 leaves the promise as it is, and nothing else would handle its rejection)
  results.catch(() => {});
  return { search: proxy({ query: 'boots', results }), fulfil, reject };
}

describe('reportValtioProxy, as it asks Valtio to read a promise', () => {
  it('hands `snapshot()` a reader that gives a fulfilled promise its value, a rejected one its reason, and a pending one nothing', () => {
    captureRequests();
    rocketStateMcp.enable();
    const readersHandedOver: Array<Parameters<ValtioSnapshot>[1]> = [];
    // (Valtio 1.7.3 to 1.13 call the reader for every promise in the state; Valtio 2 never does)
    const snapshotThatKeepsTheReader: ValtioSnapshot = (proxyObject, readPromise) => {
      readersHandedOver.push(readPromise);
      return snapshot(proxyObject);
    };
    const search = proxy({ query: 'boots' });
    stops.push(
      reportValtioProxyWith(snapshotThatKeepsTheReader, subscribe, search, { identify: 'Search' }),
    );
    const [readPromise] = readersHandedOver;

    // (Valtio 1 marks a promise as it settles: `status`, then `value` or `reason`)
    expect(readPromise({ status: 'fulfilled', value: ['boot'] } as object)).toEqual(['boot']);
    const offline = new Error('offline');
    expect(readPromise({ status: 'pending' } as object)).toBeUndefined();
    expect(readPromise({ status: 'rejected', reason: offline } as object)).toEqual({
      promiseRejectedWith: offline,
    });
  });
});

describe.runIf(valtioMajor === 2)('reportValtioProxy, with a promise in Valtio 2', () => {
  it('writes the promise as a promise while it is pending', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search } = createSearch();
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    await afterSettling();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { query: 'boots', results: { __type: 'Promise' } },
    ]);
  });

  it('reports the state again as the promise is fulfilled, with the value in its place', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search, fulfil } = createSearch();
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    fulfil(['boot']);
    await afterSettling();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { query: 'boots', results: { __type: 'Promise' } },
      { query: 'boots', results: ['boot'] },
    ]);
  });

  it('reports the state again as the promise is rejected, with the reason in its place', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search, reject } = createSearch();
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    reject(new Error('offline'));
    await afterSettling();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { query: 'boots', results: { __type: 'Promise' } },
      {
        query: 'boots',
        results: { promiseRejectedWith: { __type: 'Error', value: 'Error: offline' } },
      },
    ]);
  });

  it('keeps reporting the value a promise settled to as the rest of the state changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search, fulfil } = createSearch();
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    fulfil(['boot']);
    await afterSettling();
    search.query = 'hats';
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)[2]).toEqual({
      query: 'hats',
      results: ['boot'],
    });
  });

  it('waits for each promise once, however often the state is reported', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const { search } = createSearch();
    const waitedFor = vi.spyOn(search.results, 'then');
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    search.query = 'hats';
    await afterThisTurn();

    expect(waitedFor).toHaveBeenCalledTimes(1);
  });

  it('waits for no promise while no session is on', async () => {
    captureRequests();
    const { search } = createSearch();
    const waitedFor = vi.spyOn(search.results, 'then');
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    search.query = 'hats';
    await afterThisTurn();

    expect(waitedFor).not.toHaveBeenCalled();
  });

  it('reports nothing as a promise settles after it was ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search, fulfil } = createSearch();
    const stop = reportValtioProxy(search, { identify: 'Search' });
    stop();
    fulfil(['boot']);
    await afterSettling();

    expect(labelsAndEndings(requests)).toEqual(['Search', 'Search ended']);
  });
});

describe.runIf(valtioMajor === 1)('reportValtioProxy, with a promise in Valtio 1', () => {
  it('leaves the promise out while it is pending, and reports the rest of the state', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { search } = createSearch();
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    search.query = 'hats';
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { query: 'boots' },
      { query: 'hats' },
    ]);
  });

  it.skipIf(hidesFulfilledPromises)(
    'reports a change as the promise is fulfilled, with the value it was fulfilled with',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { search, fulfil } = createSearch();
      stops.push(reportValtioProxy(search, { identify: 'Search' }));
      fulfil(['boot']);
      await afterSettling();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { query: 'boots' },
        { query: 'boots', results: ['boot'] },
      ]);
    },
  );

  it.runIf(hidesFulfilledPromises)(
    'reports a change as the promise is fulfilled, still without it (Valtio 1.7.3 to 1.10.0)',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { search, fulfil } = createSearch();
      stops.push(reportValtioProxy(search, { identify: 'Search' }));
      fulfil(['boot']);
      await afterSettling();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { query: 'boots' },
        { query: 'boots' },
      ]);
    },
  );

  it.skipIf(showsRejectedPromises)(
    'leaves a rejected promise out, and goes on reporting the rest of the state',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { search, reject } = createSearch();
      stops.push(reportValtioProxy(search, { identify: 'Search' }));
      reject(new Error('offline'));
      await afterSettling();
      search.query = 'hats';
      await afterThisTurn();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { query: 'boots' },
        { query: 'boots' },
        { query: 'hats' },
      ]);
    },
  );

  it.runIf(showsRejectedPromises)(
    'writes a rejected promise as the reason it was rejected with (Valtio 1.10.1 to 1.13)',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { search, reject } = createSearch();
      stops.push(reportValtioProxy(search, { identify: 'Search' }));
      reject(new Error('offline'));
      await afterSettling();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { query: 'boots' },
        {
          query: 'boots',
          results: { promiseRejectedWith: { __type: 'Error', value: 'Error: offline' } },
        },
      ]);
    },
  );
});
