import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportXStateStore, type XStateAtom, type XStateStore } from '../src/adapters/xstate';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { actionsOf, reportsOf, waitFor } from './adapters.xstate.helpers';
import { isXStateStoreAtLeast } from './adapters.xstate.release';
import {
  createCartStore,
  importStoreEntry,
  storeFunction,
  type CartContext,
  type Enqueue,
  type TestStore,
} from './adapters.xstateStore.stores';

/**
 * What later releases of XState Store added: atoms (3.5.0), asynchronous atoms (3.9.0),
 * `store.with()` for extensions (3.14.0), `persist` (3.17.0), `enqueue.trigger` (4.0.0).
 * Each test runs from the release that has what it uses.
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function report(store: TestStore, identify = 'Cart') {
  stops.push(reportXStateStore(store as unknown as XStateStore, { identify }));
}

type Atom<Value> = XStateAtom<Value> & { set(value: Value): void };

describe.skipIf(!isXStateStoreAtLeast('3.5.0'))('reportXStateStore with an atom', () => {
  const createAtom = storeFunction('createAtom') as unknown as <Value>(
    valueOrCompute: Value | (() => Value),
  ) => Atom<Value>;

  it('reports what the atom holds, and each change, with no action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const count = createAtom(0);
    stops.push(reportXStateStore(count, { identify: 'Count' }));
    count.set(1);
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value])).toEqual([
      [undefined, 0],
      [undefined, 1],
    ]);
  });

  it('reports a computed atom, through `select`, subscribing once a session reads it', async () => {
    const requests = captureRequests();
    const count = createAtom(1);
    const compute = vi.fn(() => ({ doubled: count.get() * 2 }));
    const doubled = createAtom(compute);
    stops.push(
      reportXStateStore(doubled, { identify: 'Doubled', select: (value) => value.doubled }),
    );
    count.set(2);
    expect(compute).not.toHaveBeenCalled();

    rocketStateMcp.enable();
    count.set(3);
    await untilSent();

    expect(reportsOf(requests).map((report) => report.value)).toEqual([4, 6]);
  });

  it('reports what `store.select()` picks of a store', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore();
    const itemCount = cart.select!((context) => context.items.length);
    stops.push(reportXStateStore(itemCount, { identify: 'Items' }));
    cart.send({ type: 'add', item: 'tea' });
    await untilSent();

    expect(reportsOf(requests).map((report) => report.value)).toEqual([0, 1]);
  });
});

describe.skipIf(!isXStateStoreAtLeast('3.9.0'))('reportXStateStore with later features', () => {
  it('reports an asynchronous atom as it loads', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const createAsyncAtom = storeFunction('createAsyncAtom') as unknown as (
      load: () => Promise<string>,
    ) => XStateAtom<unknown>;
    stops.push(
      reportXStateStore(
        createAsyncAtom(async () => 'ready'),
        { identify: 'Greeting' },
      ),
    );
    await waitFor();

    expect(reportsOf(requests).map((report) => report.value)).toEqual([
      { status: 'pending' },
      { status: 'done', data: 'ready' },
    ]);
  });

  it('reports the event that emitted something or ran an effect, and neither of those', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const ranEffects: string[] = [];
    const cart = createCartStore({
      announce: (context, _event, enqueue: Enqueue & { [name: string]: unknown }) => {
        enqueue.emit.announced({ count: context.items.length });
        // (`effect` in brackets: the build shortens a property of that name)
        (enqueue['effect'] as (effect: () => void) => void)(() => ranEffects.push('ran'));
        return context;
      },
    });
    report(cart);
    cart.send({ type: 'announce' });
    await untilSent();

    expect(ranEffects).toEqual(['ran']);
    expect(actionsOf(requests)).toEqual([undefined, { type: 'announce' }]);
  });
});

// (`store.with()` is there from 3.14.0; before, `undoRedo` wraps the store's configuration)
describe.skipIf(!isXStateStoreAtLeast('3.14.0'))('reportXStateStore with `undoRedo`', () => {
  it('leaves out the history `undoRedo` adds, which `select` is given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { undoRedo } = await importStoreEntry('undo');
    const cart = createCartStore().with!((undoRedo as () => unknown)());
    /** The fields the extension adds (`past` and `future`, or `events` and `undoStack`) */
    const historyFields = (snapshot: object) =>
      Object.keys(snapshot).filter(
        (field) => !['status', 'context', 'output', 'error'].includes(field),
      );
    report(cart);
    stops.push(
      reportXStateStore(cart as unknown as XStateStore, {
        identify: 'Cart history',
        select: historyFields,
      }),
    );
    cart.send({ type: 'add', item: 'tea' });
    cart.send({ type: 'undo' });
    await untilSent();

    const reports = sentEvents(requests).map((event) => [
      event.identify,
      event.action,
      event.value,
    ]);
    expect(reports.filter(([identify]) => identify === 'Cart')).toEqual([
      ['Cart', undefined, { status: 'active', context: { items: [] } }],
      ['Cart', { type: 'add', item: 'tea' }, { status: 'active', context: { items: ['tea'] } }],
      ['Cart', { type: 'undo' }, { status: 'active', context: { items: [] } }],
    ]);
    expect(reports.slice(-1)[0]).toEqual([
      'Cart history',
      { type: 'undo' },
      historyFields((cart as unknown as { getSnapshot(): object })['getSnapshot']()),
    ]);
    expect(reports.slice(-1)[0]?.[2]).not.toEqual([]);
  });
});

describe.skipIf(!isXStateStoreAtLeast('3.17.0'))('reportXStateStore with `persist`', () => {
  /** Storage that answers when the test says, as `AsyncStorage` does. */
  function createWaitingStorage(saved: Record<string, string>) {
    const waiting: Array<() => void> = [];
    return {
      getItem: (key: string) =>
        new Promise<string | null>((resolve) => waiting.push(() => resolve(saved[key] ?? null))),
      setItem: async (key: string, text: string) => void (saved[key] = text),
      removeItem: async (key: string) => void delete saved[key],
      answer: () => waiting.splice(0).forEach((resolveRead) => resolveRead()),
    };
  }

  it('shows whether the store is hydrated, and the hydration as its type alone, from `persist`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { persist, rehydrateStore } = await importStoreEntry('persist');
    const storage = createWaitingStorage({
      cart: JSON.stringify({ context: { items: ['saved'] }, version: 0 }),
    });
    const cart = createCartStore().with!(
      (persist as (options: object) => unknown)({ name: 'cart', storage }),
    );
    report(cart);
    // (Storage that answers later is read when the app asks for it)
    void (rehydrateStore as (store: unknown) => Promise<void>)(cart);
    storage.answer();
    await waitFor(10);

    const hydration = reportsOf(requests).find(
      (reported) => (reported.action as { type?: string } | undefined)?.type !== undefined,
    );
    expect(reportsOf(requests)[0].value).toEqual({
      status: 'active',
      context: { items: [] },
      hydrated: false,
    });
    expect(hydration).toEqual({
      action: { type: '__persist.rehydrate' },
      origin: 'persist',
      value: { status: 'active', context: { items: ['saved'] }, hydrated: true },
    });
  });
});

describe.skipIf(!isXStateStoreAtLeast('4.0.0'))('reportXStateStore with `enqueue.trigger`', () => {
  it('reports the events a transition triggers as the one event that started them', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore({
      addTwo: (context, _event, enqueue) => {
        enqueue.trigger.add({ item: 'tea' });
        enqueue.trigger.add({ item: 'milk' });
        return context;
      },
    });
    report(cart);
    cart.send({ type: 'addTwo' });
    await untilSent();

    expect(
      reportsOf(requests).map((reported) => [reported.action, reported.value.context]),
    ).toEqual([
      [undefined, { items: [] }],
      [{ type: 'addTwo' }, { items: ['tea', 'milk'] } satisfies CartContext],
    ]);
  });
});
