import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore, type WritableAtom } from 'jotai/vanilla';
import { atomWithReducer } from 'jotai/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { PENDING } from './adapters.jotai.promises';

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** The actions the requests carried, in the order the app reported them. */
const sentActions = (requests: Parameters<typeof sentEvents>[0]) =>
  sentEvents(requests).map((event) => event.action);

describe('reportJotaiAtoms and the write that made a change', () => {
  it('names a write of a reported atom by its label, leaving out the value it now shows', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 5);
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'Count' }]);
  });

  it('leaves out an updater function given to `set`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, function increment(count: number) {
      return count + 1;
    });
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'Count' });
  });

  it('names a write-only atom by its key in `actions`, on every atom its write changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const itemsAtom = atom<string[]>([]);
    const totalAtom = atom(0);
    const addItemAtom = atom(null, (get, set, item: string) => {
      set(itemsAtom, [...get(itemsAtom), item]);
      set(totalAtom, get(totalAtom) + 1);
    });
    stops.push(
      reportJotaiAtoms(
        store,
        { Items: itemsAtom, Total: totalAtom },
        { actions: { AddItem: addItemAtom } },
      ),
    );
    store.set(addItemAtom, 'tea');
    await untilSent();

    expect(eventTypes(requests).slice(2)).toEqual(['jotai/Items', 'jotai/Total']);
    expect(sentActions(requests).slice(2)).toEqual([
      { type: 'AddItem', args: ['tea'] },
      { type: 'AddItem', args: ['tea'] },
    ]);
  });

  it('keeps the argument of a reported atom that is not the value it now holds', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const scoreAtom: WritableAtom<number, [number], void> = atom(1, (get, set, by: number) =>
      set(scoreAtom, get(scoreAtom) + by),
    );
    stops.push(reportJotaiAtoms(store, { Score: scoreAtom }));
    store.set(scoreAtom, 2);
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [1, undefined],
      [3, { type: 'Score', args: [2] }],
    ]);
  });

  it('keeps the arguments that are not functions, in their order', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const totalAtom = atom(0);
    const applyAtom = atom(null, (get, set, by: number, round: (total: number) => number) =>
      set(totalAtom, round(get(totalAtom) + by)),
    );
    stops.push(reportJotaiAtoms(store, { Total: totalAtom }, { actions: { Apply: applyAtom } }));
    store.set(applyAtom, 2.4, Math.round);
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'Apply', args: [2.4] });
  });

  it('keeps the argument of an `atomWithReducer` as it was given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const counterAtom = atomWithReducer(0, (count: number, action: { type: 'add'; by: number }) =>
      action.type === 'add' ? count + action.by : count,
    );
    stops.push(reportJotaiAtoms(store, { Counter: counterAtom }));
    store.set(counterAtom, { type: 'add', by: 2 });
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'Counter', args: [{ type: 'add', by: 2 }] });
  });

  it('names an atom no call labels by its `debugLabel`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const resetAtom = atom(null, (_get, set) => set(countAtom, 0));
    resetAtom.debugLabel = 'resetCount';
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 3);
    store.set(resetAtom);
    await untilSent();

    expect(sentActions(requests)[2]).toEqual({ type: 'resetCount' });
  });

  it('names an atom by its label rather than its `debugLabel`, and by `actions` above both', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    countAtom.debugLabel = 'countAtom';
    const otherStore = createStore();
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(countAtom, 1);
    stops.push(
      reportJotaiAtoms(otherStore, { Count: countAtom }, { actions: { SetCount: countAtom } }),
    );
    otherStore.set(countAtom, 2);
    await untilSent();

    expect(sentActions(requests).filter(Boolean)).toEqual([
      { type: 'Count' },
      { type: 'SetCount' },
    ]);
  });

  it('reports no action for a write of an atom that has no name', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const unnamedAtom = atom(null, (_get, set) => set(countAtom, 4));
    stops.push(reportJotaiAtoms(store, { Count: countAtom }));
    store.set(unnamedAtom);
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [0, undefined],
      [4, undefined],
    ]);
  });
});

describe('reportJotaiAtoms and writes inside writes', () => {
  it('reports a write that a write function makes through `store.set` as part of the outer one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const syncAtom = atom(null, () => store.set(countAtom, 9));
    stops.push(reportJotaiAtoms(store, { Count: countAtom }, { actions: { Sync: syncAtom } }));
    store.set(syncAtom);
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'Sync' });
  });

  it('reports a write that a listener makes as part of the write that woke it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const doubledAtom = atom(0);
    store.sub(countAtom, () => store.set(doubledAtom, store.get(countAtom) * 2));
    stops.push(reportJotaiAtoms(store, { Count: countAtom, Doubled: doubledAtom }));
    store.set(countAtom, 3);
    await untilSent();

    expect(
      sentEvents(requests)
        .slice(2)
        .map((event) => [event.identify, event.action]),
    ).toEqual([
      ['Doubled', { type: 'Count' }],
      ['Count', { type: 'Count' }],
    ]);
  });

  it('reports no action for what a write function writes after it awaits', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const loadAtom = atom(null, async (_get, set) => {
      set(countAtom, 1);
      await Promise.resolve();
      set(countAtom, 2);
    });
    stops.push(reportJotaiAtoms(store, { Count: countAtom }, { actions: { Load: loadAtom } }));
    await store.set(loadAtom);
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, { type: 'Load' }, undefined]);
  });

  it('reports no action for what a promise writes as it settles after the write', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const userIdAtom = atom(1);
    const userAtom = atom(async (get) => `user ${get(userIdAtom)}`);
    stops.push(reportJotaiAtoms(store, { User: userAtom }, { actions: { UserId: userIdAtom } }));
    await untilSent();
    store.set(userIdAtom, 2);
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [PENDING, undefined],
      ['user 1', undefined],
      [PENDING, { type: 'UserId', args: [2] }],
      ['user 2', undefined],
    ]);
  });

  it('reports no action for what an `onMount` writes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const statusAtom = atom('idle');
    statusAtom.onMount = (setStatus) => setStatus('listening');
    stops.push(reportJotaiAtoms(store, { Status: statusAtom }));
    await untilSent();

    expect(sentActions(requests)).toEqual([undefined, undefined]);
  });
});

describe('reportJotaiAtoms and a write that throws', () => {
  it('hands the error to the caller, and reports what the write changed before it, with its action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const failingAtom = atom(null, (_get, set) => {
      set(countAtom, 1);
      throw new Error('refused');
    });
    stops.push(reportJotaiAtoms(store, { Count: countAtom }, { actions: { Fail: failingAtom } }));

    expect(() => store.set(failingAtom)).toThrow('refused');
    await untilSent();
    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [0, undefined],
      [1, { type: 'Fail' }],
    ]);
  });

  it('names the next write by itself alone, and does not report the change of the one that threw again', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const countAtom = atom(0);
    const labelAtom = atom('a');
    const failingAtom = atom(null, (_get, set) => {
      set(countAtom, 1);
      throw new Error('refused');
    });
    stops.push(reportJotaiAtoms(store, { Count: countAtom, Label: labelAtom }));

    expect(() => store.set(failingAtom)).toThrow('refused');
    store.set(labelAtom, 'b');
    await untilSent();
    expect(sentEvents(requests).map((event) => [event.identify, event.action])).toEqual([
      ['Count', undefined],
      ['Label', undefined],
      ['Count', undefined],
      ['Label', { type: 'Label' }],
    ]);
  });
});
