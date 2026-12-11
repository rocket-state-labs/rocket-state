import { describe, it, expect, vi, afterEach } from 'vitest';
import { atom, createStore, type PrimitiveAtom } from 'jotai/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportJotaiAtoms, reportJotaiFamily } from '../src/adapters/jotai';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { familyMakerThatCannotList, listingFamilyMakers } from './adapters.jotai.familyMakers';

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** The labels and the values the requests carried, in the order the app reported them. */
const sentReports = (requests: Parameters<typeof sentEvents>[0]) =>
  sentEvents(requests).map((event) => [event.identify, event.value]);

interface Todo {
  title: string;
  done: boolean;
}

if (listingFamilyMakers.length === 0) {
  it.skip('reportJotaiFamily: no `atomFamily()` that lists its members is installed (jotai/utils before 2.9.2 or from 3.0.0, and no jotai-family)', () => {});
}

describe.each(listingFamilyMakers)(
  'reportJotaiFamily, with the `atomFamily()` of %s',
  (_, atomFamily) => {
    /** A family of todos, each made with its id as its title, whose mounts are counted. */
    function createTodoFamily() {
      const mounted = vi.fn();
      const unmounted = vi.fn();
      const todoFamily = atomFamily((id: number) => {
        const todoAtom = atom<Todo>({ title: `todo ${id}`, done: false });
        todoAtom.onMount = () => {
          mounted(id);
          return () => unmounted(id);
        };
        return todoAtom;
      });
      return { todoFamily, mounted, unmounted };
    }

    it('reports each member that exists at the call, under the name of the family and its param', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      todoFamily(1);
      todoFamily(2);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      await untilSent();

      expect(sentReports(requests)).toEqual([
        ['Todo:1', { title: 'todo 1', done: false }],
        ['Todo:2', { title: 'todo 2', done: false }],
      ]);
    });

    it('reports a member the family makes later, once the code that made it has finished', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily, mounted } = createTodoFamily();
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      store.set(todoFamily(3), { title: 'tea', done: false });

      expect(mounted).not.toHaveBeenCalled();
      await untilSent();
      expect(mounted).toHaveBeenCalledWith(3);
      expect(sentReports(requests)).toEqual([['Todo:3', { title: 'tea', done: false }]]);
    });

    it('reports every member the family makes in one go', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      [4, 5, 6].forEach((id) => todoFamily(id));
      await untilSent();

      expect(eventTypes(requests)).toEqual(['jotai/Todo:4', 'jotai/Todo:5', 'jotai/Todo:6']);
    });

    it('names a write of a member by its name', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      todoFamily(3);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      store.set(todoFamily(3), { title: 'todo 3', done: true });
      await untilSent();

      expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
        [{ title: 'todo 3', done: false }, undefined],
        [{ title: 'todo 3', done: true }, { type: 'Todo:3' }],
      ]);
    });

    it('names a write by the `actions` of a `reportJotaiAtoms` call of the same store', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      const toggleAtom = atom(null, (get, set, id: number) => {
        const todo = get(todoFamily(id));
        set(todoFamily(id), { ...todo, done: !todo.done });
      });
      todoFamily(1);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      stops.push(reportJotaiAtoms(store, {}, { actions: { Toggle: toggleAtom } }));
      store.set(toggleAtom, 1);
      await untilSent();

      expect(sentEvents(requests)[1].action).toEqual({ type: 'Toggle', args: [1] });
    });

    it('reports what a write that threw changed of a member, with its action', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      const failingAtom = atom(null, (_get, set) => {
        set(todoFamily(1), { title: 'todo 1', done: true });
        throw new Error('refused');
      });
      failingAtom.debugLabel = 'Fail';
      todoFamily(1);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));

      expect(() => store.set(failingAtom)).toThrow('refused');
      await untilSent();
      expect(sentEvents(requests).map((event) => [event.value, event.action])).toEqual([
        [{ title: 'todo 1', done: false }, undefined],
        [{ title: 'todo 1', done: true }, { type: 'Fail' }],
      ]);
    });

    it('ends a member the family removes, and its label, once, and unmounts it', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily, unmounted } = createTodoFamily();
      const firstTodoAtom = todoFamily(1);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      todoFamily.remove(1);
      store.set(firstTodoAtom, { title: 'gone', done: true });
      await untilSent();

      expect(unmounted).toHaveBeenCalledWith(1);
      expect(labelsAndEndings(requests)).toEqual(['Todo:1', 'Todo:1 ended']);
      expect(sentReports(requests)[0]).toEqual(['Todo:1', { title: 'todo 1', done: false }]);
    });

    it('ends the members `setShouldRemove` removes', () => {
      captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily, unmounted } = createTodoFamily();
      todoFamily(1);
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      todoFamily.setShouldRemove(() => true);

      expect(unmounted).toHaveBeenCalledWith(1);
    });

    it('never reports a member removed before it was reported', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily, mounted } = createTodoFamily();
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      todoFamily(1);
      todoFamily.remove(1);
      await untilSent();

      expect(mounted).not.toHaveBeenCalled();
      expect(sentEvents(requests)).toHaveLength(0);
    });

    it('reports once a member the family made again as the call read it', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily } = createTodoFamily();
      let isExpired = false;
      todoFamily.setShouldRemove(() => isExpired);
      todoFamily(1);
      isExpired = true;
      stops.push(reportJotaiFamily(store, todoFamily, { identify: 'Todo' }));
      isExpired = false;
      await untilSent();

      expect(eventTypes(requests)).toEqual(['jotai/Todo:1']);
    });

    it('ends every member, and hears of the family no more, when the function it returned is called', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { todoFamily, mounted, unmounted } = createTodoFamily();
      todoFamily(1);
      const stop = reportJotaiFamily(store, todoFamily, { identify: 'Todo' });
      todoFamily(2);
      stop();
      store.set(todoFamily(1), { title: 'tea', done: true });
      todoFamily(3);
      await untilSent();

      expect(unmounted).toHaveBeenCalledWith(1);
      expect(mounted).toHaveBeenCalledTimes(1);
      expect(labelsAndEndings(requests)).toEqual(['Todo:1', 'Todo:1 ended']);
    });

    it('ends every member all the same when an `onUnmount` throws as it ends, and hands that on', () => {
      captureRequests();
      const store = createStore();
      const unmounted = vi.fn();
      const scoreFamily = atomFamily((id: number) => {
        const scoreAtom = atom(id);
        scoreAtom.onMount = () => () => {
          unmounted(id);
          if (id === 1) {
            throw new Error('score 1 is gone');
          }
        };
        return scoreAtom;
      });
      scoreFamily(1);
      scoreFamily(2);
      const stop = reportJotaiFamily(store, scoreFamily, { identify: 'Score' });

      // (Jotai hands the error on as it is, or gathered with others in an `AggregateError`)
      expect(stop).toThrow();
      expect(unmounted.mock.calls).toEqual([[1], [2]]);
    });
  },
);

describe.each(listingFamilyMakers)(
  'the names reportJotaiFamily gives, with the `atomFamily()` of %s',
  (_, atomFamily) => {
    /** The labels a family's members are reported under, given these params. */
    async function labelsOf<Param>(
      params: Param[],
      identifyParam?: (param: Param) => string,
    ): Promise<string[]> {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const family = atomFamily((_param: Param) => atom(0));
      params.forEach((param) => family(param));
      stops.push(reportJotaiFamily(store, family, { identify: 'Cell', identifyParam }));
      await untilSent();
      return sentEvents(requests).map((event) => event.identify);
    }

    it('names a member by a string or a number param as it is', async () => {
      expect(await labelsOf<string | number>(['a1', 7])).toEqual(['Cell:a1', 'Cell:7']);
    });

    it('names a member by the JSON of any other param, its properties in the order of their names', async () => {
      expect(await labelsOf([{ y: 2, x: 1, at: [{ b: 1, a: 0 }] }, true, undefined])).toEqual([
        'Cell:{"at":[{"a":0,"b":1}],"x":1,"y":2}',
        'Cell:true',
        'Cell:undefined',
      ]);
    });

    it('names a member by `identifyParam` for a param that is not a string or a number', async () => {
      const labels = await labelsOf<{ x: number; y: number } | string>(
        [{ x: 1, y: 2 }, 'a1'],
        (param) => (typeof param === 'string' ? 'never' : `${param.x}-${param.y}`),
      );
      expect(labels).toEqual(['Cell:1-2', 'Cell:a1']);
    });

    it('names a member by its kind where JSON cannot hold its param', async () => {
      const holdsItself: Record<string, unknown> = {};
      holdsItself.self = holdsItself;
      expect(await labelsOf([BigInt(1), holdsItself])).toEqual([
        'Cell:[object BigInt]',
        'Cell:[object Object]',
      ]);
    });

    it('names a member by its kind where `identifyParam` throws', async () => {
      const failing = () => {
        throw new Error('no name');
      };
      expect(await labelsOf([{ x: 1 }], failing)).toEqual(['Cell:[object Object]']);
    });

    it('reports two members that would have one name under names of their own', async () => {
      expect(await labelsOf([{ x: 1 }, { x: 1 }, { x: 1 }])).toEqual([
        'Cell:{"x":1}',
        'Cell:{"x":1}#2',
        'Cell:{"x":1}#3',
      ]);
    });

    it('names the write of a numbered member by its param, and its change under its number', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const family = atomFamily((_param: { x: number }) => atom(0));
      family({ x: 1 });
      const secondMember = family({ x: 1 });
      stops.push(reportJotaiFamily(store, family, { identify: 'Cell' }));
      store.set(secondMember, 5);
      await untilSent();

      expect(sentEvents(requests)[2]).toMatchObject({
        identify: 'Cell:{"x":1}#2',
        value: 5,
        action: { type: 'Cell:{"x":1}' },
      });
    });

    it('numbers a member whose name the member of another call holds, as for another store', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const family = atomFamily((id: number) => atom(id));
      family(1);
      stops.push(reportJotaiFamily(createStore(), family, { identify: 'Cell' }));
      stops.push(reportJotaiFamily(createStore(), family, { identify: 'Cell' }));
      await untilSent();

      expect(eventTypes(requests)).toEqual(['jotai/Cell:1', 'jotai/Cell:1#2']);
    });

    it('frees the name of a member the family removed', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const family = atomFamily((_param: { x: number }) => atom(0));
      const firstParam = { x: 1 };
      family(firstParam);
      stops.push(reportJotaiFamily(store, family, { identify: 'Cell' }));
      family.remove(firstParam);
      family({ x: 1 });
      await untilSent();

      expect(labelsAndEndings(requests)).toEqual([
        'Cell:{"x":1}',
        'Cell:{"x":1} ended',
        'Cell:{"x":1}',
      ]);
    });
  },
);

describe.each(listingFamilyMakers)(
  'reportJotaiFamily and an `onMount` that throws, with the `atomFamily()` of %s',
  (_, atomFamily) => {
    /** A family whose member 2 cannot be mounted, and whose unmounts are counted. */
    function createFamilyWithBrokenMember() {
      const unmounted = vi.fn();
      const socketFamily = atomFamily((id: number) => {
        const socketAtom: PrimitiveAtom<string> = atom('closed');
        socketAtom.onMount = () => {
          if (id === 2) {
            throw new Error('the socket is closed');
          }
          return () => unmounted(id);
        };
        return socketAtom;
      });
      return { socketFamily, unmounted };
    }

    it('makes the call throw for a member that exists, and ends every member', () => {
      captureRequests();
      rocketStateMcp.enable();
      const store = createStore();
      const { socketFamily, unmounted } = createFamilyWithBrokenMember();
      socketFamily(1);
      socketFamily(2);

      expect(() => reportJotaiFamily(store, socketFamily, { identify: 'Socket' })).toThrow();
      expect(unmounted).toHaveBeenCalledWith(1);
    });

    it('ends a member made later whose `onMount` throws, reports nothing more of it, and throws nowhere', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      const store = createStore();
      const { socketFamily } = createFamilyWithBrokenMember();
      stops.push(reportJotaiFamily(store, socketFamily, { identify: 'Socket' }));
      socketFamily(2);
      await untilSent();
      store.set(socketFamily(2), 'open');
      socketFamily(3);
      await untilSent();
      process.off('unhandledRejection', unhandled);

      expect(unhandled).not.toHaveBeenCalled();
      expect(labelsAndEndings(requests)).toEqual(['Socket:2', 'Socket:2 ended', 'Socket:3']);
      expect(sentEvents(requests)[0].value).toBe('closed');
    });
  },
);

describe('reportJotaiFamily and a family that cannot list its members', () => {
  /** A function shaped as a family, whose `unstable_listen` does as it is told. */
  function createFamilyShape(unstableListen?: unknown) {
    return Object.assign((id: number) => atom(id), {
      getParams: () => [],
      unstable_listen: unstableListen as () => () => void,
    });
  }

  it('throws an error that says so for a function that has no `getParams`, and wraps nothing', () => {
    const store = createStore();
    const ownSet = store.set;
    const notAFamily = Object.assign((id: number) => atom(id), {
      unstable_listen: () => () => {},
    }) as unknown as Parameters<typeof reportJotaiFamily>[1];

    expect(() => reportJotaiFamily(store, notAFamily, { identify: 'Todo' })).toThrow(
      /cannot list its atoms/,
    );
    expect(store.set).toBe(ownSet);
  });

  it('throws that error where `unstable_listen` is missing, throws or hands back no function', () => {
    const store = createStore();
    const ownSet = store.set;
    const failing = () => {
      throw new Error('changed without notice');
    };
    for (const unstableListen of [undefined, failing, () => 'no function']) {
      expect(() =>
        reportJotaiFamily(store, createFamilyShape(unstableListen), { identify: 'Todo' }),
      ).toThrow(/cannot list its atoms/);
    }
    expect(store.set).toBe(ownSet);
  });

  it('hears nothing of a family whose `unstable_listen` handed back no function', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const mounted = vi.fn();
    const memberAtom = atom(0);
    memberAtom.onMount = mounted;
    let tellFamilyEvent: (event: unknown) => void = () => {};
    const family = createFamilyShape((listener: (event: unknown) => void) => {
      tellFamilyEvent = listener;
      return 'no function';
    });

    expect(() => reportJotaiFamily(createStore(), family, { identify: 'Todo' })).toThrow();
    tellFamilyEvent({ type: 'CREATE', param: 1, atom: memberAtom });
    await untilSent();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('never throws into the call of the family for an event of a shape it does not know', () => {
    let tellFamilyEvent: (event: unknown) => void = () => {};
    const family = createFamilyShape((listener: (event: unknown) => void) => {
      tellFamilyEvent = listener;
      return () => {};
    });
    stops.push(reportJotaiFamily(createStore(), family, { identify: 'Todo' }));

    expect(() => tellFamilyEvent(null)).not.toThrow();
    expect(() => tellFamilyEvent({ type: 'UPDATE' })).not.toThrow();
  });

  it.skipIf(familyMakerThatCannotList === undefined)(
    'throws that error for the `atomFamily()` of Jotai before 2.9.2 (only on those releases)',
    () => {
      const scoreFamily = familyMakerThatCannotList!((id: number) => atom(id));

      expect(() => reportJotaiFamily(createStore(), scoreFamily, { identify: 'Score' })).toThrow(
        /cannot list its atoms/,
      );
    },
  );
});
