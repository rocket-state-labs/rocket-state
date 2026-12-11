import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore, type Atom, type PrimitiveAtom } from 'jotai/vanilla';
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

/** The values and the actions the requests carried, in the order the app reported them. */
const sentReports = (requests: Parameters<typeof sentEvents>[0]) =>
  sentEvents(requests).map((event) => [event.value, event.action]);

/** A store whose methods are its class's, as a store an app wrote itself may be. */
class StoreOnPrototype {
  constructor(private readonly jotaiStore = createStore()) {}
  get(atomToRead: Atom<unknown>) {
    return this.jotaiStore.get(atomToRead);
  }
  set(atomToWrite: PrimitiveAtom<number>, value: number) {
    return this.jotaiStore.set(atomToWrite, value);
  }
  sub(atomToWatch: Atom<unknown>, listener: () => void) {
    return this.jotaiStore.sub(atomToWatch, listener);
  }
}

describe("reportJotaiAtoms and the store's `set`", () => {
  it('leaves `set` working, and handing back what the write returns, with and without a session', () => {
    captureRequests();
    const store = createStore();
    const countAtom = atom(0);
    const nextAtom = atom(null, (get, set) => {
      set(countAtom, get(countAtom) + 1);
      return get(countAtom);
    });
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));

    expect(store.set(nextAtom)).toBe(1);
    rocketStateMcp.enable();
    expect(store.set(nextAtom)).toBe(2);
  });

  it("wraps a store's `set` once for every call that reports its atoms, and puts it back after the last", () => {
    captureRequests();
    const store = createStore();
    const ownSet = store.set;
    const stopFirst = reportJotaiAtoms(store, { First: atom(1) });
    const wrappedSet = store.set;
    const stopSecond = reportJotaiAtoms(store, { Second: atom(2) });

    expect(wrappedSet).not.toBe(ownSet);
    expect(store.set).toBe(wrappedSet);
    stopFirst();
    expect(store.set).toBe(wrappedSet);
    stopSecond();
    expect(store.set).toBe(ownSet);
    expect(Object.keys(store)).toEqual(Object.keys(createStore()));
  });

  it('names a write by the atoms of every call that reports the store', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const resetAtom = atom(null, (_get, set) => set(countAtom, 0));
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    stops.push(reportJotaiAtoms(store, { Other: atom('') }, { actions: { Reset: resetAtom } }));
    store.set(countAtom, 2);
    store.set(resetAtom);
    await untilSent();

    expect(sentReports(requests).slice(2)).toEqual([
      [2, { type: 'Count' }],
      [0, { type: 'Reset' }],
    ]);
  });

  it('wraps the `set` of a store that has it from its prototype, and takes the wrapper off again', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = new StoreOnPrototype();
    const countAtom = atom(0);
    const stop = reportJotaiAtoms(store, { Count: countAtom });
    store.set(countAtom, 3);
    stop();
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [0, undefined],
      [3, { type: 'Count' }],
      [undefined, undefined],
    ]);
    expect(labelsAndEndings(requests)).toEqual(['Count', 'Count', 'Count ended']);
    expect(Object.prototype.hasOwnProperty.call(store, 'set')).toBe(false);
  });

  it('reports a frozen store with no actions, and leaves its `set` as it is', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = Object.freeze(createStore());
    const ownSet = store.set;
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 1);
    await untilSent();

    expect(store.set).toBe(ownSet);
    expect(sentReports(requests)).toEqual([
      [0, undefined],
      [1, undefined],
    ]);
  });

  it('reports a store that has no `set` with no actions', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const jotaiStore = createStore();
    const readOnlyStore: JotaiStore = { get: jotaiStore.get, sub: jotaiStore.sub };
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(readOnlyStore, { Count: countAtom }));
    jotaiStore.set(countAtom, 1);
    await untilSent();

    expect(sentReports(requests)).toEqual([
      [0, undefined],
      [1, undefined],
    ]);
  });

  it('leaves a wrapper another library put on top in place, and then only passes writes on', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const stop = reportJotaiAtoms(store, { Count: countAtom });
    const wrappedSet = store.set;
    const otherWrapper: typeof store.set = (...setArguments) => wrappedSet(...setArguments);
    store.set = otherWrapper;
    stop();
    stops.push(reportJotaiAtoms(store, { Again: countAtom }));
    store.set(countAtom, 5);
    await untilSent();

    expect(sentReports(requests).slice(-1)).toEqual([[5, { type: 'Again' }]]);
    stops.splice(0).forEach((stopReport) => stopReport());
    expect(store.set).toBe(otherWrapper);
  });

  it('ends without throwing when the app froze the store after it was wrapped', () => {
    captureRequests();
    const store = createStore();
    const countAtom = atom(0);
    const stop = reportJotaiAtoms(store, { Count: countAtom });
    Object.freeze(store);

    expect(stop).not.toThrow();
    expect(store.set(countAtom, 1)).toBeUndefined();
    expect(store.get(countAtom)).toBe(1);
  });
});
