import { describe, it, expect, vi, afterEach } from 'vitest';
import { proxy, ref, snapshot, subscribe } from 'valtio/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import {
  reportValtioProxyWith,
  type ValtioSnapshot,
  type ValtioSubscribe,
} from '../src/adapters/valtio/reportValtioProxyWith';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * What of the state is reported (`select`), and how the adapter reads it: once per turn,
 * whenever Valtio calls it, and member by member.
 */

/** Lets Valtio tell its subscribers of the mutations made so far, then sends. */
const afterThisTurn = untilSent;

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** Valtio's `snapshot()` as the adapter is handed it. */
const valtioSnapshot = snapshot as unknown as ValtioSnapshot;

/** A state that keeps every past value of `value` in a `ref()`, as `valtio-history` does. */
function createHistory() {
  const editor = proxy({
    value: { text: '' },
    history: ref({ snapshots: [] as Array<{ text: string }>, index: -1 }),
    get canUndo() {
      return this.history.index > 0;
    },
  });
  const save = () => {
    editor.history.snapshots.push(snapshot(editor).value);
    editor.history.index += 1;
  };
  return { editor, save };
}

describe('reportValtioProxy, with select', () => {
  it('reports what select makes of the snapshot, and not the rest', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { editor, save } = createHistory();
    stops.push(
      reportValtioProxy(editor, {
        identify: 'Editor',
        select: (state) => ({ value: state.value, canUndo: state.canUndo }),
      }),
    );
    editor.value.text = 'a';
    save();
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { value: { text: '' }, canUndo: false },
      { value: { text: 'a' }, canUndo: false },
    ]);
  });

  it('hears a change that puts another object where select reads, unlike a proxy inside', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { editor } = createHistory();
    stops.push(reportValtioProxy(editor, { identify: 'Editor', select: (state) => state.value }));
    // (`valtio-history` puts another object in `value` on undo and redo)
    editor.value = { text: 'undone' };
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { text: '' },
      { text: 'undone' },
    ]);
  });

  it('makes no report of a change while select throws, and throws nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = proxy({ total: 0 });
    stops.push(
      reportValtioProxy(cart, {
        identify: 'Cart',
        select: (state) => {
          if (state.total === 4) {
            throw new Error('not now');
          }
          return state;
        },
      }),
    );
    cart.total = 4;
    await afterThisTurn();
    cart.total = 5;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ total: 0 }, { total: 5 }]);
  });
});

describe('reportValtioProxy, reading the state', () => {
  it('makes one report of a turn in which it is called at every write', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = proxy({ total: 0 });
    let callbacks: Array<() => void> = [];
    const argumentCounts: number[] = [];
    const subscribeEveryWrite: ValtioSubscribe = (...subscribeArguments) => {
      argumentCounts.push(subscribeArguments.length);
      callbacks.push(subscribeArguments[1]);
      return () => {
        callbacks = [];
      };
    };
    stops.push(
      reportValtioProxyWith(valtioSnapshot, subscribeEveryWrite, cart, { identify: 'Cart' }),
    );
    cart.total = 1;
    callbacks.forEach((callback) => callback());
    cart.total = 2;
    callbacks.forEach((callback) => callback());
    cart.total = 3;
    callbacks.forEach((callback) => callback());
    await afterThisTurn();

    expect(argumentCounts).toEqual([2]);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ total: 0 }, { total: 3 }]);
  });

  it('reports nothing of a turn it was ended in', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = proxy({ total: 0 });
    let callback = () => {};
    const subscribeAndKeep: ValtioSubscribe = (_proxyObject, listener) => {
      callback = listener;
      return () => {};
    };
    const stop = reportValtioProxyWith(valtioSnapshot, subscribeAndKeep, cart, {
      identify: 'Cart',
    });
    cart.total = 4;
    callback();
    stop();
    await afterThisTurn();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended']);
  });

  it('writes a getter that throws in what `select` returns as what it threw, and reports the rest', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = proxy({ total: 0 });
    stops.push(
      reportValtioProxy(cart, {
        identify: 'Cart',
        select: (state) => ({
          total: state.total,
          get average(): number {
            throw new Error('no items');
          },
        }),
      }),
    );
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { total: 0, average: { getterThrew: { __type: 'Error', value: 'Error: no items' } } },
    ]);
  });

  it('makes no report while a getter of the state throws, as Valtio’s `snapshot()` throws with it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = proxy({
      items: [] as number[],
      get average(): number {
        if (this.items.length === 0) {
          throw new Error('no items');
        }
        return this.items[0];
      },
    });
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    await afterThisTurn();
    cart.items.push(4);
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ items: [4], average: 4 }]);
  });

  it('leaves a value that contains itself to the session, which writes it as Circular', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const node: Record<string, unknown> = { name: 'root' };
    node.self = node;
    const tree = proxy({ node: ref(node) });
    stops.push(reportValtioProxy(tree, { identify: 'Tree' }));
    await afterThisTurn();

    expect(sentEvents(requests)[0].value).toEqual({
      node: { name: 'root', self: { __type: 'Circular' } },
    });
  });

  it('writes a value of a kind of its own, as a Date, as the session writes it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const event = proxy({ at: new Date(0) });
    stops.push(reportValtioProxy(event, { identify: 'Event' }));
    await afterThisTurn();

    expect(sentEvents(requests)[0].value).toEqual({
      at: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
    });
  });
});
