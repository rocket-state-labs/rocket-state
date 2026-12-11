import { describe, it, expect, afterEach } from 'vitest';
import { action, configure, flow, observable, runInAction } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(observableToReport: object, identify: string) {
  stops.push(reportMobxObservable(observableToReport, { identify }));
}

/** The action of every event the requests carried after the first, in the order they were reported. */
function changeActions(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests)
    .slice(1)
    .map(
      (event) =>
        event.action as { type: string; args?: unknown[]; flow?: { run: number; step: unknown } },
    );
}

/** A promise, and the function that settles it. */
function createPending<Value>() {
  let resolve!: (value: Value) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/**
 * A cart that loads its lines in two steps, with a flow of its own: each call waits for
 * the next of `responses`.
 */
function createCart(...responses: Array<Promise<Array<{ id: number }>>>) {
  const cart = observable({ status: 'idle', lines: [] as Array<{ id: number }> });
  const loadCart = flow(function* load(cartId: number, options: { force: boolean }) {
    cart.status = options.force ? 'reloading' : 'loading';
    try {
      const lines: Array<{ id: number }> = yield responses.shift();
      cart.lines = lines;
      cart.status = 'done';
    } catch {
      cart.status = 'failed';
      throw new Error(`Cart ${cartId} could not be loaded`);
    }
  });
  return { cart, loadCart };
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  configure({ enforceActions: 'observed' });
});

describe('reportMobxObservable and the steps of a flow', () => {
  it('names each step by the flow, with the arguments of the call, its run and the step', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { cart, loadCart } = createCart(Promise.resolve([{ id: 1 }]));
    connect(cart, 'Cart');
    await loadCart(7, { force: true });
    await untilSent();

    const run = changeActions(requests)[0].flow?.run;
    expect(changeActions(requests)).toEqual([
      { type: 'load', args: [7, { force: true }], flow: { run, step: 0 } },
      { type: 'load', args: [7, { force: true }], flow: { run, step: 1 } },
    ]);
    expect(sentEvents(requests)[2].value).toEqual({ status: 'done', lines: [{ id: 1 }] });
  });

  it('gives the steps of two calls of one flow a run each, with the arguments of each call', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const first = createPending<Array<{ id: number }>>();
    const second = createPending<Array<{ id: number }>>();
    const { cart, loadCart } = createCart(first.promise, second.promise);
    connect(cart, 'Cart');
    const loading = [loadCart(1, { force: false }), loadCart(2, { force: true })];
    second.resolve([{ id: 2 }]);
    await loading[1];
    first.resolve([{ id: 1 }]);
    await loading[0];
    await untilSent();

    const actions = changeActions(requests);
    expect(actions.map((stepAction) => [stepAction.args, stepAction.flow?.step])).toEqual([
      [[1, { force: false }], 0],
      [[2, { force: true }], 0],
      [[2, { force: true }], 1],
      [[1, { force: false }], 1],
    ]);
    expect(actions[0].flow?.run).not.toBe(actions[1].flow?.run);
    expect(actions[2].flow?.run).toBe(actions[1].flow?.run);
    expect(actions[3].flow?.run).toBe(actions[0].flow?.run);
  });

  it('names the step of a call that throws, with the arguments of the call', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const pending = createPending<Array<{ id: number }>>();
    const { cart, loadCart } = createCart(pending.promise);
    connect(cart, 'Cart');
    const loading = loadCart(7, { force: false });
    pending.reject(new Error('Offline'));

    await expect(loading).rejects.toThrow('Cart 7 could not be loaded');
    await untilSent();
    expect(changeActions(requests)[1]).toEqual({
      type: 'load',
      args: [7, { force: false }],
      flow: { run: expect.any(Number), step: 1 },
    });
    expect(sentEvents(requests)[2].value).toEqual({ status: 'failed', lines: [] });
  });

  it('names the cancelling of a call, with the arguments of the call', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ status: 'idle' });
    const loadCart = flow(function* load(cartId: number) {
      try {
        cart.status = `loading ${cartId}`;
        yield new Promise(() => {});
      } finally {
        cart.status = 'cancelled';
      }
    });
    connect(cart, 'Cart');
    const loading = loadCart(7);
    loading.cancel();
    await loading.catch(() => {});
    await untilSent();

    expect(changeActions(requests)).toEqual([
      { type: 'load', args: [7], flow: { run: expect.any(Number), step: 0 } },
      { type: 'load', args: [7], flow: { run: expect.any(Number), step: 'cancel' } },
    ]);
  });

  it('keeps the arguments of the latest hundred calls only', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ loaded: [] as number[] });
    const loadCart = flow(function* load(cartId: number) {
      yield new Promise((resolve) => setTimeout(resolve, 0));
      cart.loaded.push(cartId);
    });
    connect(cart, 'Cart');
    const calls = Array.from({ length: 101 }, (_, index) => loadCart(index));
    await Promise.all(calls);
    await untilSent();

    const actions = changeActions(requests);
    expect(actions).toHaveLength(101);
    expect(actions[0]).toEqual({ type: 'load', flow: { run: expect.any(Number), step: 1 } });
    expect(actions[1].args).toEqual([1]);
    expect(actions[100].args).toEqual([100]);
  });

  it('names the step of a call that began before the watching, with no arguments', async () => {
    const requests = captureRequests();
    const pending = createPending<Array<{ id: number }>>();
    const { cart, loadCart } = createCart(pending.promise);
    connect(cart, 'Cart');
    const loading = loadCart(7, { force: false });
    rocketStateMcp.enable();
    pending.resolve([{ id: 1 }]);
    await loading;
    await untilSent();

    expect(changeActions(requests)).toEqual([
      { type: 'load', flow: { run: expect.any(Number), step: 1 } },
    ]);
  });

  it('names the step of a flow inside an action of the app by that action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { cart, loadCart } = createCart(new Promise(() => {}));
    connect(cart, 'Cart');
    action('openCart', () => loadCart(7, { force: false }))();
    await untilSent();

    expect(changeActions(requests)).toEqual([{ type: 'openCart' }]);
  });

  it('names an action whose name only looks like a flow’s step as it is', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0 });
    connect(cart, 'Cart');
    action('load - runid: soon - yield 1', () => {
      cart.items = 1;
    })();
    await untilSent();

    expect(changeActions(requests)).toEqual([{ type: 'load - runid: soon - yield 1' }]);
  });
});

describe('reportMobxObservable and a write after an `await`', () => {
  it('names `runInAction(() => ...)` after an `await` as MobX does, "<unnamed action>"', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: [] as string[] });
    connect(cart, 'Cart');
    async function loadItems() {
      const items = await Promise.resolve(['tea']);
      runInAction(() => {
        cart.items = items;
      });
    }
    await loadItems();
    await untilSent();

    expect(changeActions(requests)).toEqual([{ type: '<unnamed action>' }]);
  });

  it('names it by the function `runInAction` is given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: [] as string[] });
    connect(cart, 'Cart');
    async function loadItems() {
      const items = await Promise.resolve(['tea']);
      runInAction(function saveItems() {
        cart.items = items;
      });
    }
    await loadItems();
    await untilSent();

    expect(changeActions(requests)).toEqual([{ type: 'saveItems' }]);
  });
});
