import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import {
  reportXStateStore,
  type ReportXStateStoreOptions,
  type XStateStore,
} from '../src/adapters/xstate';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { actionsOf, endingsOf, reportsOf } from './adapters.xstate.helpers';
import { isXStateStoreAtLeast } from './adapters.xstate.release';
import { createCartStore, type CartContext, type TestStore } from './adapters.xstateStore.stores';

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Reports a store of the tests' shape as `Cart`. */
function reportCart(store: TestStore, options: Partial<ReportXStateStoreOptions> = {}) {
  stops.push(reportXStateStore(store as unknown as XStateStore, { identify: 'Cart', ...options }));
}

/** The same store with `inspect` hidden, as a store of 1.x, 2.0 and 2.1 is. */
function withoutInspect(store: TestStore): TestStore {
  return Object.assign(Object.create(store) as TestStore, { inspect: undefined });
}

const inspectable = isXStateStoreAtLeast('2.2.0');

describe('reportXStateStore', () => {
  it('reports the status and context of the store as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    reportCart(createCartStore());
    await untilSent();

    expect(eventTypes(requests)).toEqual(['xstateStore/Cart']);
    expect(requests[0].batch.state).toEqual({ Cart: { status: 'active', context: { items: [] } } });
  });

  it.skipIf(!inspectable)(
    'reports each event the store is sent as its action (2.2.0 on)',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const cart = createCartStore();
      reportCart(cart);
      cart.send({ type: 'add', item: 'tea' });
      await untilSent();

      expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
        [undefined, { items: [] }],
        [{ type: 'add', item: 'tea' }, { items: ['tea'] }],
      ]);
    },
  );

  it.skipIf(!inspectable)(
    'reports a send that changed nothing, and one whose type no transition handles',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const cart = createCartStore();
      reportCart(cart);
      cart.send({ type: 'keep' });
      cart.send({ type: 'nothing-handles-this' });
      await untilSent();

      expect(actionsOf(requests)).toEqual([
        undefined,
        { type: 'keep' },
        { type: 'nothing-handles-this' },
      ]);
    },
  );

  it('reports each change of a store that cannot be inspected, with no action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore();
    reportCart(withoutInspect(cart));
    cart.send({ type: 'add', item: 'tea' });
    await untilSent();

    expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
      [undefined, { items: [] }],
      [undefined, { items: ['tea'] }],
    ]);
  });

  it('subscribes to a store that cannot be inspected only once a session reads it', async () => {
    const requests = captureRequests();
    const cart = withoutInspect(createCartStore());
    const subscribe = vi.spyOn(cart, 'subscribe');
    reportCart(cart);
    expect(subscribe).not.toHaveBeenCalled();

    rocketStateMcp.enable();
    cart.send({ type: 'add', item: 'tea' });
    await untilSent();

    expect(subscribe).toHaveBeenCalledOnce();
    expect(reportsOf(requests).slice(-1)[0]?.value.context).toEqual({ items: ['tea'] });
  });

  it.skipIf(!inspectable)(
    'reports nothing while no session is on, and the store as a session starts',
    async () => {
      const requests = captureRequests();
      const cart = createCartStore();
      reportCart(cart);
      cart.send({ type: 'add', item: 'tea' });
      rocketStateMcp.enable();
      await untilSent();

      expect(reportsOf(requests).map((report) => [report.action, report.value.context])).toEqual([
        [undefined, { items: ['tea'] }],
      ]);
    },
  );

  it('gives `select` the whole snapshot as plain data, and shows what it returns', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const selected: unknown[] = [];
    reportCart(createCartStore(), {
      select: (snapshot) => {
        selected.push(snapshot);
        return (snapshot.context as CartContext).items.length;
      },
    });
    await untilSent();

    expect(selected[0]).toMatchObject({ status: 'active', context: { items: [] } });
    expect(requests[0].batch.state).toEqual({ Cart: 0 });
  });

  it('makes no report that `select` throws for, and never throws into `send()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore();
    reportCart(cart, {
      select: () => {
        throw new Error('not shown');
      },
    });
    cart.send({ type: 'add', item: 'tea' });
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it.skipIf(!inspectable)(
    'reports a change an ignored event made without it, and an ignored one that changed nothing not at all',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const cart = createCartStore();
      reportCart(cart, { ignoreEvent: (event) => event.type !== 'keep' && event.type !== 'add' });
      cart.send({ type: 'nothing-handles-this' });
      cart.send({ type: 'keep' });
      reportCart(cart, { identify: 'Silent cart', ignoreEvent: () => true });
      cart.send({ type: 'add', item: 'tea' });
      await untilSent();

      expect(sentEvents(requests).map((event) => [event.identify, event.action])).toEqual([
        ['Cart', undefined],
        ['Cart', { type: 'keep' }],
        ['Silent cart', undefined],
        ['Cart', { type: 'add', item: 'tea' }],
        ['Silent cart', undefined],
      ]);
    },
  );

  it('reports nothing of a send a transition threw on', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore({
      fail: () => {
        throw new Error('refused');
      },
    });
    reportCart(cart);
    expect(() => cart.send({ type: 'fail' })).toThrow('refused');
    await untilSent();

    expect(actionsOf(requests)).toEqual([undefined]);
  });

  it('ends the label when its function is called, and reports nothing after', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCartStore();
    const stop = reportXStateStore(cart as unknown as XStateStore, { identify: 'Cart' });
    stop();
    stop();
    cart.send({ type: 'add', item: 'tea' });
    await untilSent();

    expect(endingsOf(requests)).toEqual([false, true]);
  });

  it('ends the subscription of a store that cannot be inspected', async () => {
    rocketStateMcp.enable();
    const cart = withoutInspect(createCartStore());
    const unsubscribes: Array<() => void> = [];
    const subscribe = cart.subscribe.bind(cart);
    cart.subscribe = (observer) => {
      const subscription = subscribe(observer);
      const unsubscribe = vi.fn(() => subscription.unsubscribe());
      unsubscribes.push(unsubscribe);
      return { unsubscribe };
    };
    const stop = reportXStateStore(cart as unknown as XStateStore, { identify: 'Cart' });
    stop();

    expect(unsubscribes).toHaveLength(1);
    expect(unsubscribes[0]).toHaveBeenCalledOnce();
  });
});
