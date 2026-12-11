import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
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

/** What a pending atom is written as on the wire: its promise. */
const PENDING = { __type: 'Promise' };

/** A promise the test settles when it chooses. */
function createRequest<Value>() {
  let resolve: (value: Value) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/**
 * `true` where the store hands an async atom one promise for all its requests (Jotai 2.9.0
 * to 2.9.3): a promise that settles as the newest request does. There, a request that
 * replaces another leaves the atom holding the same promise, and nothing new is reported
 * until it settles; everywhere else the atom holds a new promise, reported as it is.
 */
const keepsOnePromiseForEveryRequest = (() => {
  const store = createStore();
  const requestIdAtom = atom(1);
  const requestAtom = atom((get) => {
    get(requestIdAtom);
    return new Promise<never>(() => {});
  });
  const unsubscribe = store.sub(requestAtom, () => {});
  const firstPromise = store.get(requestAtom);
  store.set(requestIdAtom, 2);
  const isSamePromise = store.get(requestAtom) === firstPromise;
  unsubscribe();
  return isSamePromise;
})();

describe('reportJotaiAtoms and async atoms', () => {
  it('reports an async atom as its promise while it is pending, then the value it resolved to', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<string[]>();
    const postsAtom = atom(() => request.promise);
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom }));
    request.resolve(['hello']);
    await untilSent();

    expect(sentValues(requests)).toEqual([PENDING, ['hello']]);
  });

  it('reports a rejected promise as the reason it was rejected with, apart from a value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<string[]>();
    const postsAtom = atom(() => request.promise);
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom }));
    request.reject(new Error('offline'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      PENDING,
      { promiseRejectedWith: { __type: 'Error', value: 'Error: offline' } },
    ]);
  });

  it('leaves no rejection of a reported atom unhandled', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const store = createStore();
    const postsAtom = atom(() => Promise.reject(new Error('offline')));
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off('unhandledRejection', unhandled);

    expect(unhandled).not.toHaveBeenCalled();
  });

  it('reports an atom that holds an `Error` as that error, apart from a rejected one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const lastErrorAtom = atom(new Error('offline'));
    stops.push(reportJotaiAtoms(store, { LastError: lastErrorAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([{ __type: 'Error', value: 'Error: offline' }]);
  });

  it('reports a new request of an async atom, and never the value of the one it replaced', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const requestsById = new Map([
      [1, createRequest<string>()],
      [2, createRequest<string>()],
    ]);
    const userIdAtom = atom(1);
    const userAtom = atom((get) => requestsById.get(get(userIdAtom))!.promise);
    stops.push(reportJotaiAtoms(store, { User: userAtom }));
    store.set(userIdAtom, 2);
    requestsById.get(2)!.resolve('Grace');
    await untilSent();
    requestsById.get(1)!.resolve('Ada');
    await untilSent();

    expect(sentValues(requests)).toEqual(
      keepsOnePromiseForEveryRequest ? [PENDING, 'Grace'] : [PENDING, PENDING, 'Grace'],
    );
  });

  it('does not report a promise that settles after the atom was given a plain value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<number>();
    const countAtom = atom<Promise<number> | number>(request.promise);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 5);
    request.resolve(1);
    await untilSent();

    expect(sentValues(requests)).toEqual([PENDING, 5]);
  });

  it('reports nothing of a promise that settles after the report was ended', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<number>();
    const countAtom = atom(() => request.promise);
    const stop = reportJotaiAtoms(store, { Count: countAtom });
    stop();
    request.resolve(1);
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Count', 'Count ended']);
    expect(sentValues(requests)[0]).toEqual(PENDING);
  });

  it('reports a settled value once, and not again at a later write elsewhere in the store', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<string[]>();
    const postsAtom = atom(() => request.promise);
    const filterAtom = atom('all');
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom }));
    request.resolve(['hello']);
    await untilSent();
    store.set(filterAtom, 'done');
    await untilSent();

    expect(sentValues(requests)).toEqual([PENDING, ['hello']]);
  });

  it('reports an atom that hands on the promise of another, and one that awaits it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<number>();
    const countAtom = atom(() => request.promise);
    const sameCountAtom = atom((get) => get(countAtom));
    const nextCountAtom = atom(async (get) => (await get(countAtom)) + 1);
    stops.push(reportJotaiAtoms(store, { Same: sameCountAtom, Next: nextCountAtom }));
    request.resolve(1);
    await untilSent();

    expect(sentValues(requests)).toEqual([PENDING, PENDING, 1, 2]);
  });

  it('reads no promise while no session is on, and leaves the atom resolving as before', async () => {
    const requests = captureRequests();
    const store = createStore();
    const request = createRequest<number>();
    const countAtom = atom(() => request.promise);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    request.resolve(1);

    await expect(store.get(countAtom)).resolves.toBe(1);
    expect(requests).toHaveLength(0);
  });
});

describe('reportJotaiAtoms and an atom that fails', () => {
  it('reports what the read of a derived atom threw, and the app reading it still gets the error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const totalAtom = atom<number>(() => {
      throw new RangeError('no prices');
    });
    stops.push(reportJotaiAtoms(store, { Total: totalAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([{ __type: 'Error', value: 'RangeError: no prices' }]);
    expect(() => store.get(totalAtom)).toThrow('no prices');
  });

  it('lets the error of a write reach the caller of `set`, and reports nothing for it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const failingWriteAtom = atom(null, () => {
      throw new Error('refused');
    });
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));

    expect(() => store.set(failingWriteAtom)).toThrow('refused');
    await untilSent();
    expect(sentValues(requests)).toEqual([0]);
  });
});
