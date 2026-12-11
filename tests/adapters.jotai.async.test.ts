import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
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

/** What a pending atom is written as on the wire: `undefined`, as `unwrap()` reads it. */
const PENDING = { __type: 'Undefined' };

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

describe('reportJotaiAtoms and async atoms', () => {
  it('reports an async atom as `undefined` while it is pending, then the value it resolved to', async () => {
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

  it('reports a rejected promise as its error, and leaves no rejection unhandled', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const request = createRequest<string[]>();
    const postsAtom = atom(() => request.promise);
    stops.push(reportJotaiAtoms(store, { Posts: postsAtom }));
    request.reject(new Error('offline'));
    await untilSent();

    expect(sentValues(requests)).toEqual([PENDING, { __type: 'Error', value: 'Error: offline' }]);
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

    expect(sentValues(requests)).toEqual([PENDING, PENDING, 'Grace']);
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

    expect(sentValues(requests)).toEqual([PENDING]);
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
