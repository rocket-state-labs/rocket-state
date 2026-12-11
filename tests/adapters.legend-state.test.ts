import { describe, it, expect, vi, afterEach } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
import { rocketStateMcp } from '../src/adapters';
import { reportLegendObservable, type LegendObservable } from '../src/adapters/legend-state';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * Every test runs with the two releases installed, each named by its version:
 * `@legendapp/state` (version 2, or a release of version 1 when one is tried) and
 * `@legendapp/state-v3` (a pre-release of version 3). The tests are typed against
 * version 3's functions, and each version's own functions run: that the observables of
 * both fit the adapter as they are, without a cast, is `adapters.legend-state.types.test.ts`.
 */
const legendStateVersions = [
  {
    name: `Legend-State ${legendStateV2Version}`,
    legendState: legendStateV2 as unknown as typeof legendStateV3,
  },
  { name: `Legend-State ${legendStateV3Version}`, legendState: legendStateV3 },
];

function createShop() {
  return { cart: { items: [{ id: 7, qty: 1 }], total: 12 }, user: 'Ada' };
}

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(legendStateVersions)('reportLegendObservable with $name', ({ legendState }) => {
  it('reports what the observable holds as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['legend/Shop']);
    expect(requests[0].batch.state).toEqual({ Shop: createShop() });
  });

  it('reports a change deep inside the observable as a change of the observable', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.cart.items[0].qty.set(2);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      createShop(),
      { cart: { items: [{ id: 7, qty: 2 }], total: 12 }, user: 'Ada' },
    ]);
  });

  it('names no action and no origin for a change the app made', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.user.set('Grace');
    await untilSent();

    const change = sentEvents(requests)[1];
    expect(change.value).toMatchObject({ user: 'Grace' });
    expect('action' in change).toBe(false);
    expect('origin' in change).toBe(false);
  });

  it('reports once for every write made outside a batch', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.user.set('Grace');
    shop$.cart.total.set(20);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      createShop(),
      { ...createShop(), user: 'Grace' },
      { cart: { items: [{ id: 7, qty: 1 }], total: 20 }, user: 'Grace' },
    ]);
  });

  it('reports once for a batch, with what the batch left', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    legendState.batch(() => {
      shop$.user.set('Grace');
      shop$.cart.total.set(20);
    });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      createShop(),
      { cart: { items: [{ id: 7, qty: 1 }], total: 20 }, user: 'Grace' },
    ]);
  });

  it('reports once for the writes between `beginBatch()` and `endBatch()`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    legendState.beginBatch();
    try {
      shop$.user.set('Grace');
      shop$.user.set('Edsger');
    } finally {
      legendState.endBatch();
    }
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      createShop(),
      { ...createShop(), user: 'Edsger' },
    ]);
  });

  it('reports nothing for a write that leaves the value as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.user.set('Ada');
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('reports a key that was deleted as gone', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.cart.total.delete();
    await untilSent();

    expect(sentEvents(requests)[1].value).toEqual({
      cart: { items: [{ id: 7, qty: 1 }] },
      user: 'Ada',
    });
  });

  it('reports what the array methods of an observable array do', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const scores$ = legendState.observable([3, 1]);
    stops.push(reportLegendObservable(scores$, { identify: 'Scores' }));
    scores$.push(2);
    scores$[0].set(9);
    scores$.splice(1, 1);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      [3, 1],
      [3, 1, 2],
      [9, 1, 2],
      [9, 2],
    ]);
  });

  it('reports an observable that holds a primitive', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const count$ = legendState.observable(0);
    stops.push(reportLegendObservable(count$, { identify: 'Count' }));
    count$.set(1);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1]);
  });

  it('writes a `Map` and a `Set` it holds as their entries, and reports their changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable({
      prices: new Map([['tea', 2]]),
      tags: new Set(['new']),
    });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.prices.set('coffee', 3);
    shop$.tags.add('sale');
    shop$.prices.delete('tea');
    shop$.tags.delete('new');
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { prices: { __type: 'Map', value: [['tea', 2]] }, tags: { __type: 'Set', value: ['new'] } },
      {
        prices: {
          __type: 'Map',
          value: [
            ['tea', 2],
            ['coffee', 3],
          ],
        },
        tags: { __type: 'Set', value: ['new'] },
      },
      {
        prices: {
          __type: 'Map',
          value: [
            ['tea', 2],
            ['coffee', 3],
          ],
        },
        tags: { __type: 'Set', value: ['new', 'sale'] },
      },
      {
        prices: { __type: 'Map', value: [['coffee', 3]] },
        tags: { __type: 'Set', value: ['new', 'sale'] },
      },
      {
        prices: { __type: 'Map', value: [['coffee', 3]] },
        tags: { __type: 'Set', value: ['sale'] },
      },
    ]);
  });

  it('writes a `Date` it holds, and a function, as tags', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const order$ = legendState.observable({
      placedAt: new Date(0),
      summarise: function summarise() {},
    });
    stops.push(reportLegendObservable(order$, { identify: 'Order' }));
    await untilSent();

    expect(sentEvents(requests)[0].value).toEqual({
      placedAt: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
      summarise: { __type: 'Function', value: 'summarise' },
    });
  });

  it('reports a `computed()` by its value, and again when what it reads changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    const itemCount$ = legendState.computed(() =>
      shop$.cart.items.get().reduce((count, item) => count + item.qty, 0),
    );
    stops.push(reportLegendObservable(itemCount$, { identify: 'ItemCount' }));
    shop$.cart.items.push({ id: 8, qty: 2 });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([1, 3]);
  });

  it('reports a child observable under its own label beside its parent', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    stops.push(reportLegendObservable(shop$.cart, { identify: 'Cart' }));
    shop$.cart.total.set(20);
    shop$.user.set('Grace');
    await untilSent();

    // (Legend-State tells the listener of the child before the listener of the parent)
    expect(eventTypes(requests)).toEqual([
      'legend/Shop',
      'legend/Cart',
      'legend/Cart',
      'legend/Shop',
      'legend/Shop',
    ]);
    expect(sentEvents(requests)[2].value).toEqual({ items: [{ id: 7, qty: 1 }], total: 20 });
    expect(sentEvents(requests)[4].value).toEqual({
      cart: { items: [{ id: 7, qty: 1 }], total: 20 },
      user: 'Grace',
    });
  });

  it('stops listening to the observable when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendState.observable(createShop());
    const stop = reportLegendObservable(shop$, { identify: 'Shop' });
    stop();
    stop();
    shop$.user.set('Grace');
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop ended']);
  });

  it('lets the one of two observables under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstShop$ = legendState.observable(createShop());
    const secondShop$ = legendState.observable(createShop());
    const stopFirst = reportLegendObservable(firstShop$, { identify: 'Shop' });
    stops.push(reportLegendObservable(secondShop$, { identify: 'Shop' }));
    firstShop$.user.set('Grace');
    secondShop$.user.set('Alan');
    stopFirst();
    await untilSent();

    expect(labelsAndEndings(requests)).toEqual(['Shop', 'Shop', 'Shop', 'Shop']);
    expect(sentEvents(requests).map((event) => (event.value as { user: string }).user)).toEqual([
      'Ada',
      'Ada',
      'Grace',
      'Alan',
    ]);
  });

  it('tells a session that starts later what the observable holds by then', async () => {
    const requests = captureRequests();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.user.set('Grace');
    rocketStateMcp.enable();
    shop$.user.set('Edsger');
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { ...createShop(), user: 'Grace' },
      { ...createShop(), user: 'Edsger' },
    ]);
  });

  it('leaves the observable working as before while no session is on', () => {
    const requests = captureRequests();
    const shop$ = legendState.observable(createShop());
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.cart.items.push({ id: 8, qty: 1 });

    expect(shop$.cart.items.get()).toHaveLength(2);
    expect(requests).toHaveLength(0);
  });

  it('lets an error Legend-State throws for a write reach the app, and reports nothing for it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const frozenSettings: { theme: string } = Object.freeze({ theme: 'dark' });
    const settings$ = legendState.observable(frozenSettings);
    stops.push(reportLegendObservable(settings$, { identify: 'Settings' }));

    expect(() => settings$.theme.set('light')).toThrow(TypeError);
    await untilSent();
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ theme: 'dark' }]);
  });

  it('reports a promise it holds by its value once the promise settles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let settle: (user: { name: string }) => void = () => {};
    const user$ = legendState.observable(
      new Promise<{ name: string }>((resolve) => (settle = resolve)),
    );
    stops.push(reportLegendObservable(user$, { identify: 'User' }));
    settle({ name: 'Ada' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    const values = sentEvents(requests).map((event) => event.value);
    expect(values[values.length - 1]).toEqual({ name: 'Ada' });
  });
});

describe('reportLegendObservable with any observable', () => {
  it('skips a report it cannot read, and throws nothing into the write', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let isReadable = true;
    let announceChange: () => void = () => {};
    const flakyObservable: LegendObservable = {
      peek() {
        if (!isReadable) {
          throw new Error('not readable now');
        }
        return { ready: true };
      },
      onChange(listener) {
        announceChange = () => listener({ value: undefined });
        return () => {};
      },
    };
    stops.push(reportLegendObservable(flakyObservable, { identify: 'Flaky' }));
    isReadable = false;

    expect(() => announceChange()).not.toThrow();
    await untilSent();
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ ready: true }]);
  });
});
