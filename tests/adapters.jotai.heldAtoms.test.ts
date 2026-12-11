import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore, type PrimitiveAtom } from 'jotai/vanilla';
import { splitAtom } from 'jotai/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms } from '../src/adapters/jotai';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { PENDING } from './adapters.jotai.promises';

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

/** An atom whose `onMount` and `onUnmount` are counted. */
function createCountedAtom(initialValue: number) {
  const countedAtom = atom(initialValue);
  const unmounted = vi.fn();
  const mounted = vi.fn(() => unmounted);
  countedAtom.onMount = mounted;
  return { countedAtom, mounted, unmounted };
}

describe('reportJotaiAtoms and atoms held in the value of an atom', () => {
  it('reports an atom whose value is an atom as what that atom holds now', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const firstNameAtom = atom('Tanjiro');
    const nameAtomAtom = atom(firstNameAtom);
    stops.push(reportJotaiAtoms(store, { Name: nameAtomAtom }));
    store.set(firstNameAtom, 'Nezuko');
    await untilSent();

    expect(sentValues(requests)).toEqual(['Tanjiro', 'Nezuko']);
  });

  it('reports a list of atoms as what each holds now, and the change of one under its label', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const firstAtom = atom(1);
    const listAtom = atom([firstAtom, atom(2)]);
    stops.push(reportJotaiAtoms(store, { List: listAtom }));
    store.set(firstAtom, 50);
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.identify, event.value])).toEqual([
      ['List', [1, 2]],
      ['List', [50, 2]],
    ]);
  });

  it('reports the items of `splitAtom` as the values they hold, once for each change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const todosAtom = atom([
      { title: 'tea', done: false },
      { title: 'milk', done: false },
    ]);
    const todoAtomsAtom = splitAtom(todosAtom);
    stops.push(reportJotaiAtoms(store, { Todos: todoAtomsAtom }));
    store.set(store.get(todoAtomsAtom)[1], { title: 'milk', done: true });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      [
        { title: 'tea', done: false },
        { title: 'milk', done: false },
      ],
      [
        { title: 'tea', done: false },
        { title: 'milk', done: true },
      ],
    ]);
  });

  it('reports a plain object whose properties are atoms as what each holds now', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const lastNameAtom = atom('Kamado');
    const withoutPrototype = Object.assign(Object.create(null) as object, { age: atom(15) });
    const personAtom = atom({ first: atom('Tanjiro'), last: lastNameAtom, kind: 'person' });
    const recordAtom = atom(withoutPrototype);
    stops.push(reportJotaiAtoms(store, { Person: personAtom, Record: recordAtom }));
    store.set(lastNameAtom, 'K.');
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { first: 'Tanjiro', last: 'Kamado', kind: 'person' },
      { age: 15 },
      { first: 'Tanjiro', last: 'K.', kind: 'person' },
    ]);
  });

  it('names the write of a held atom as any write is named', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const doneAtom = atom(false);
    const toggleAtom = atom(null, (get, set) => set(doneAtom, !get(doneAtom)));
    stops.push(
      reportJotaiAtoms(store, { Todo: atom([doneAtom]) }, { actions: { Toggle: toggleAtom } }),
    );
    store.set(toggleAtom);
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
      [[false], undefined],
      [[true], { type: 'Toggle' }],
    ]);
  });

  it('shows a held async atom as its promise, then as the value it resolved to', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    let resolveUser: (name: string) => void = () => {};
    const userAtom = atom(() => new Promise<string>((resolve) => (resolveUser = resolve)));
    stops.push(reportJotaiAtoms(store, { Users: atom([userAtom]) }));
    resolveUser('Ada');
    await untilSent();

    expect(sentValues(requests)).toEqual([[PENDING], ['Ada']]);
  });

  it('shows a held write-only atom as `null`, and one whose read throws as what it threw', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const resetAtom = atom(null, () => {});
    const failingAtom = atom<number>(() => {
      throw new RangeError('no prices');
    });
    stops.push(reportJotaiAtoms(store, { Held: atom([resetAtom, failingAtom]) }));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      [null, { __type: 'Error', value: 'RangeError: no prices' }],
    ]);
  });

  it('reads one level down only: a list in a list keeps the atoms Jotai made', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const deepAtom = atom(1);
    store.set(deepAtom, 2);
    stops.push(reportJotaiAtoms(store, { Nested: atom([[deepAtom]]) }));
    await untilSent();

    // (Jotai's own object for the atom, whose `init` is the value it started with)
    expect(sentValues(requests)).toEqual([[[expect.objectContaining({ init: 1 })]]]);
  });

  it('takes no object of the app for an atom, nor reads into one made by a class', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const book = { title: 'Dune', read: () => 'reading', toString: () => 'Dune' };
    class Shelf {
      constructor(readonly first = atom(1)) {}
    }
    stops.push(reportJotaiAtoms(store, { Book: atom(book), Shelf: atom(new Shelf()) }));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      expect.objectContaining({ title: 'Dune', read: { __type: 'Function', value: 'read' } }),
      { first: expect.objectContaining({ init: 1 }) },
    ]);
  });
});

describe('reportJotaiAtoms and the subscription of held atoms', () => {
  it('mounts a held atom as a report finds it', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const { countedAtom, mounted } = createCountedAtom(1);
    stops.push(reportJotaiAtoms(store, { List: atom([countedAtom]) }));

    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('mounts no held atom while no session is on, as nothing is read', () => {
    captureRequests();
    const store = createStore();
    const { countedAtom, mounted } = createCountedAtom(1);
    stops.push(reportJotaiAtoms(store, { List: atom([countedAtom]) }));

    expect(mounted).not.toHaveBeenCalled();
  });

  it('reads a held atom after mounting it, so what its `onMount` writes is reported with no change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const statusAtom = atom('idle');
    statusAtom.onMount = (setStatus) => setStatus('listening');
    stops.push(reportJotaiAtoms(store, { Statuses: atom([statusAtom]) }));
    await untilSent();

    expect(sentValues(requests)).toEqual([['listening']]);
  });

  it('unmounts a held atom that leaves the value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const { countedAtom, unmounted } = createCountedAtom(1);
    const listAtom = atom<Array<PrimitiveAtom<number>>>([countedAtom]);
    stops.push(reportJotaiAtoms(store, { List: listAtom }));
    store.set(listAtom, []);
    store.set(countedAtom, 2);
    await untilSent();

    expect(unmounted).toHaveBeenCalledTimes(1);
    expect(sentValues(requests)).toEqual([[1], []]);
  });

  it('unmounts every held atom when the function it returned is called', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const { countedAtom, unmounted } = createCountedAtom(1);
    const stop = reportJotaiAtoms(store, { List: atom([countedAtom, countedAtom]) });
    stop();

    expect(unmounted).toHaveBeenCalledTimes(1);
  });

  it('mounts the held atoms when a session starts later, and reports their changes from then', async () => {
    const requests = captureRequests();
    const store = createStore();
    const { countedAtom, mounted } = createCountedAtom(1);
    stops.push(reportJotaiAtoms(store, { List: atom([countedAtom]) }));
    rocketStateMcp.enable();
    store.set(countedAtom, 2);
    await untilSent();

    expect(mounted).toHaveBeenCalledTimes(1);
    expect(sentValues(requests)).toEqual([[1], [2]]);
  });

  it('reports a held atom whose `onMount` throws, and hands that error on to no one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const socketAtom = atom('closed');
    socketAtom.onMount = () => {
      throw new Error('the socket is closed');
    };
    stops.push(reportJotaiAtoms(store, { Sockets: atom([socketAtom]) }));
    store.set(socketAtom, 'open');
    await untilSent();

    expect(sentValues(requests)).toEqual([['closed'], ['open']]);
  });

  it('hands on to no one what the `onUnmount` of a held atom throws', () => {
    captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    const socketAtom = atom('open');
    socketAtom.onMount = () => () => {
      throw new Error('the socket is gone');
    };
    const listAtom = atom([socketAtom]);
    const stop = reportJotaiAtoms(store, { Sockets: listAtom });

    expect(() => store.set(listAtom, [])).not.toThrow();
    expect(stop).not.toThrow();
  });
});
