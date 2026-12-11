import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore, getDefaultStore } from 'jotai/vanilla';
import { atomWithReset, RESET } from 'jotai/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms, type JotaiAtom } from '../src/adapters/jotai';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The values the requests carried, in the order the app reported them. */
const sentValues = (requests: Parameters<typeof sentEvents>[0]) =>
  sentEvents(requests).map((event) => event.value);

describe('reportJotaiAtoms', () => {
  it('reports what each atom holds as it is connected, each under its label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(1);
    const cartAtom = atom({ items: ['tea'], total: 3 });
    stops.push(reportJotaiAtoms(store, { Count: countAtom, Cart: cartAtom }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['jotai/Count', 'jotai/Cart']);
    expect(requests[0].batch.state).toEqual({ Count: 1, Cart: { items: ['tea'], total: 3 } });
  });

  it('reports every change of a primitive atom', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 1);
    store.set(countAtom, (count) => count + 1);
    await untilSent();

    expect(sentValues(requests)).toEqual([0, 1, 2]);
  });

  it('reports a new object written to an object atom', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const cartAtom = atom({ items: [] as string[] });
    stops.push(reportJotaiAtoms(store, { Cart: cartAtom }));
    store.set(cartAtom, (cart) => ({ items: [...cart.items, 'tea'] }));
    await untilSent();

    expect(sentValues(requests)).toEqual([{ items: [] }, { items: ['tea'] }]);
  });

  it('reports a derived atom as state, and its new value when what it reads changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const priceAtom = atom(2);
    const doubledAtom = atom((get) => get(priceAtom) * 2);
    stops.push(reportJotaiAtoms(store, { Doubled: doubledAtom }));
    store.set(priceAtom, 5);
    await untilSent();

    expect(eventTypes(requests)).toEqual(['jotai/Doubled', 'jotai/Doubled']);
    expect(sentValues(requests)).toEqual([4, 10]);
  });

  it('reports the atoms a write-only atom writes, one event for each', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const itemsAtom = atom<string[]>([]);
    const totalAtom = atom(0);
    const addItemAtom = atom(null, (get, set, item: string) => {
      set(itemsAtom, [...get(itemsAtom), item]);
      set(totalAtom, get(totalAtom) + 1);
    });
    stops.push(reportJotaiAtoms(store, { Items: itemsAtom, Total: totalAtom }));
    store.set(addItemAtom, 'tea');
    await untilSent();

    expect(eventTypes(requests).slice(2)).toEqual(['jotai/Items', 'jotai/Total']);
    expect(requests[requests.length - 1].batch.state).toEqual({ Items: ['tea'], Total: 1 });
  });

  it('reports a write-only atom given anyway as `null`, and leaves it working', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const incrementAtom = atom(null, (get, set) => set(countAtom, get(countAtom) + 1));
    // (As a caller without the types gives it: they refuse a write-only atom)
    const uncheckedAtom: JotaiAtom<unknown> = incrementAtom;
    stops.push(reportJotaiAtoms(store, { Increment: uncheckedAtom }));
    store.set(incrementAtom);
    await untilSent();

    expect(sentValues(requests)).toEqual([null]);
    expect(store.get(countAtom)).toBe(1);
  });

  it('reports atoms of two stores, each under its own label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const countAtom = atom(0);
    const firstStore = createStore();
    const secondStore = getDefaultStore();
    stops.push(reportJotaiAtoms(firstStore, { FirstCount: countAtom }));
    stops.push(reportJotaiAtoms(secondStore, { SecondCount: countAtom }));
    secondStore.set(countAtom, 7);
    await untilSent();

    expect(eventTypes(requests)).toEqual([
      'jotai/FirstCount',
      'jotai/SecondCount',
      'jotai/SecondCount',
    ]);
    expect(requests[requests.length - 1].batch.state).toEqual({ FirstCount: 0, SecondCount: 7 });
    secondStore.set(countAtom, 0);
  });

  it('reports what a reset writes to an `atomWithReset` atom', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const filterAtom = atomWithReset('all');
    stops.push(reportJotaiAtoms(store, { Filter: filterAtom }));
    store.set(filterAtom, 'done');
    store.set(filterAtom, RESET);
    await untilSent();

    expect(sentValues(requests)).toEqual(['all', 'done', 'all']);
  });

  it('reports an atom of `atomFamily`, where the installed Jotai has it (Jotai 3 removed it)', async () => {
    // (Read from the module, not imported by name: the types of Jotai 3 have no such export)
    const utilities: Record<string, unknown> = await import('jotai/vanilla/utils');
    const atomFamily = utilities.atomFamily as
      | ((createAtom: (id: number) => JotaiAtom<number>) => (id: number) => JotaiAtom<number>)
      | undefined;
    if (atomFamily === undefined) {
      return;
    }
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const scoreAtomOf = atomFamily((id) => atom(id * 10));
    stops.push(reportJotaiAtoms(store, { Score: scoreAtomOf(2) }));
    await untilSent();

    expect(sentValues(requests)).toEqual([20]);
  });

  it('writes what JSON cannot hold as the wire tags it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const oddAtom = atom({
      tags: new Set(['a']),
      byId: new Map([[1, 'one']]),
      at: new Date(0),
      missing: undefined,
    });
    const nothingAtom = atom<string | undefined>(undefined);
    stops.push(reportJotaiAtoms(store, { Odd: oddAtom, Nothing: nothingAtom }));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      {
        tags: { __type: 'Set', value: ['a'] },
        byId: { __type: 'Map', value: [[1, 'one']] },
        at: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
      },
      { __type: 'Undefined' },
    ]);
  });

  it('stops listening, and unmounts the atoms, when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const unmounted = vi.fn();
    const countAtom = atom(0);
    countAtom.onMount = () => unmounted;
    const stop = reportJotaiAtoms(store, { Count: countAtom });
    stop();
    stop();
    store.set(countAtom, 1);
    await untilSent();

    expect(unmounted).toHaveBeenCalledTimes(1);
    expect(labelsAndEndings(requests)).toEqual(['Count', 'Count ended']);
  });

  it('hands on what an `onMount` throws, and leaves no atom of the call connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const brokenAtom = atom(0);
    brokenAtom.onMount = () => {
      throw new Error('the socket is closed');
    };

    // (Jotai hands the error on as it is, or gathered with others in an `AggregateError`)
    expect(() => reportJotaiAtoms(store, { Count: countAtom, Broken: brokenAtom })).toThrow();
    store.set(countAtom, 1);
    store.set(brokenAtom, 1);
    await untilSent();

    // (What each held as it was connected, then the ending of each, and nothing after)
    expect(labelsAndEndings(requests)).toEqual(['Count', 'Broken', 'Count ended', 'Broken ended']);
    expect(sentValues(requests).slice(0, 2)).toEqual([0, 0]);
  });

  it('ends the label of every atom it reports, once each, when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const stop = reportJotaiAtoms(store, { Count: atom(0), Cart: atom({ items: [] }) });
    stop();
    stop();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Count', 'Cart', 'Count ended', 'Cart ended']);
  });

  it('lets the one of two atoms under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const firstAtom = atom(1);
    const secondAtom = atom(2);
    const stopFirst = reportJotaiAtoms(store, { Count: firstAtom });
    stops.push(reportJotaiAtoms(store, { Count: secondAtom }));
    store.set(firstAtom, 10);
    store.set(secondAtom, 20);
    stopFirst();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Count', 'Count', 'Count', 'Count']);
    expect(sentValues(requests)).toEqual([1, 2, 10, 20]);
  });

  it('reports the atoms of two stores under the same labels as one value per label: the store that changed last, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const countAtom = atom(0);
    const firstStore = createStore();
    const secondStore = createStore();
    // (A label of its own: a label is warned about once in a program)
    stops.push(reportJotaiAtoms(firstStore, { Clicks: countAtom }));
    stops.push(reportJotaiAtoms(secondStore, { Clicks: countAtom }));
    firstStore.set(countAtom, 5);
    await untilSent();

    expect(sentValues(requests)).toEqual([0, 0, 5]);
    expect(requests[0].batch.state).toEqual({ Clicks: 5 });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('lets the atom of a store that changes while no session is on take its label back, for a session that starts later', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    const countAtom = atom(0);
    const firstStore = createStore();
    stops.push(reportJotaiAtoms(firstStore, { Clicks: countAtom }));
    stops.push(reportJotaiAtoms(createStore(), { Clicks: countAtom }));
    firstStore.set(countAtom, 5);
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Clicks: 5 });
  });

  it('leaves the atoms working as before while no session is on', () => {
    const requests = captureRequests();
    const store = createStore();
    const countAtom = atom(0);
    const doubledAtom = atom((get) => get(countAtom) * 2);
    stops.push(reportJotaiAtoms(store, { Count: countAtom, Doubled: doubledAtom }));
    store.set(countAtom, 3);

    expect(store.get(doubledAtom)).toBe(6);
    expect(requests).toHaveLength(0);
  });

  it('tells a session that starts later what the atoms hold by then', async () => {
    const requests = captureRequests();
    const store = createStore();
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 4);
    rocketStateMcp.enable();
    store.set(countAtom, 5);
    await untilSent();

    expect(sentValues(requests)).toEqual([4, 5]);
  });
});
