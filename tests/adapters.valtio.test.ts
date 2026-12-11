import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import { proxy, ref, snapshot, subscribe } from 'valtio/vanilla';
import { proxyMap, proxySet } from 'valtio/vanilla/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';

interface CartState {
  items: Array<{ name: string; qty: number }>;
  total: number;
}

function createCart(): CartState {
  return proxy<CartState>({ items: [], total: 0 });
}

/** Lets Valtio tell its subscribers of the mutations made so far, then sends. */
const afterThisTurn = untilSent;

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportValtioProxy', () => {
  it('reports what the proxy holds as it is connected, as plain data', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    stops.push(reportValtioProxy(createCart(), { identify: 'Cart' }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['valtio/Cart']);
    expect(requests[0].batch.state).toEqual({ Cart: { items: [], total: 0 } });
  });

  it('reports every mutation made in one turn as one change, as Valtio tells a component', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.items.push({ name: 'tea', qty: 1 });
    cart.total = 4;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], total: 0 },
      { items: [{ name: 'tea', qty: 1 }], total: 4 },
    ]);
  });

  it('reports mutations made in turns of their own as changes of their own', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();
    cart.total = 9;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], total: 0 },
      { items: [], total: 4 },
      { items: [], total: 9 },
    ]);
  });

  it('names no action for a change: Valtio has none', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.action)).toEqual([undefined, undefined]);
  });

  it('reports a change deep inside nested objects and arrays, and a removed property', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop = proxy<{ cart: CartState; note?: string }>({
      cart: { items: [{ name: 'tea', qty: 1 }], total: 4 },
      note: 'gift',
    });
    stops.push(reportValtioProxy(shop, { identify: 'Shop' }));
    shop.cart.items[0].qty = 2;
    await afterThisTurn();
    shop.cart.items.splice(0, 1);
    delete shop.note;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { cart: { items: [{ name: 'tea', qty: 1 }], total: 4 }, note: 'gift' },
      { cart: { items: [{ name: 'tea', qty: 2 }], total: 4 }, note: 'gift' },
      { cart: { items: [], total: 4 } },
    ]);
  });

  it('reports a proxy inside another under its own label as well as in the outer one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    const shop = proxy({ cart, open: true });
    stops.push(reportValtioProxy(shop, { identify: 'Shop' }));
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();

    expect(eventTypes(requests)).toEqual([
      'valtio/Shop',
      'valtio/Cart',
      'valtio/Shop',
      'valtio/Cart',
    ]);
    expect(requests[requests.length - 1].batch.state).toEqual({
      Shop: { cart: { items: [], total: 4 }, open: true },
      Cart: { items: [], total: 4 },
    });
  });

  it('reports a getter as the value it gives', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = proxy({
      count: 1,
      get double() {
        return this.count * 2;
      },
    });
    stops.push(reportValtioProxy(counter, { identify: 'Counter' }));
    counter.count = 5;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { count: 1, double: 2 },
      { count: 5, double: 10 },
    ]);
  });

  it('writes a `ref()` value as it is when a change is reported: a change inside it is not one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const settings = proxy({ theme: 'light', canvas: ref({ width: 100 }) });
    stops.push(reportValtioProxy(settings, { identify: 'Settings' }));
    settings.canvas.width = 200;
    await afterThisTurn();
    settings.theme = 'dark';
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { theme: 'light', canvas: { width: 100 } },
      { theme: 'dark', canvas: { width: 200 } },
    ]);
  });

  it('writes a `proxyMap()` as a Map and a `proxySet()` as a Set', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const library = proxy({ ratings: proxyMap([['dune', 5]]), tags: proxySet(['sf']) });
    stops.push(reportValtioProxy(library, { identify: 'Library' }));
    library.ratings.set('emma', 4);
    library.tags.add('classic');
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      {
        ratings: { __type: 'Map', value: [['dune', 5]] },
        tags: { __type: 'Set', value: ['sf'] },
      },
      {
        ratings: {
          __type: 'Map',
          value: [
            ['dune', 5],
            ['emma', 4],
          ],
        },
        tags: { __type: 'Set', value: ['sf', 'classic'] },
      },
    ]);
  });

  it('reports a `proxyMap()` reported on its own as a Map', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const ratings = proxyMap([['dune', 5]]);
    stops.push(reportValtioProxy(ratings, { identify: 'Ratings' }));
    ratings.delete('dune');
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { __type: 'Map', value: [['dune', 5]] },
      { __type: 'Map', value: [] },
    ]);
  });

  it('writes a promise the proxy holds as a promise: Valtio 2 keeps it as it is', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const search = proxy<{ query: string; results: Promise<string[]> }>({
      query: 'boots',
      results: Promise.resolve(['boot']),
    });
    stops.push(reportValtioProxy(search, { identify: 'Search' }));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { query: 'boots', results: { __type: 'Promise' } },
    ]);
  });

  it('reads the snapshot without changing it, and the app gets the same one', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();
    const snapshotOfTheApp = snapshot(cart) as CartState;

    expect(snapshotOfTheApp).toEqual({ items: [], total: 4 });
    expect(() => {
      snapshotOfTheApp.total = 5;
    }).toThrow(TypeError);
  });

  it('stops listening to the proxy when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    const stop = reportValtioProxy(cart, { identify: 'Cart' });
    cart.total = 4;
    stop();
    await afterThisTurn();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('tells a session that starts later what the proxy holds by then', async () => {
    const requests = captureRequests();
    const cart = createCart();
    stops.push(reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();
    rocketStateMcp.enable();
    cart.total = 6;
    await afterThisTurn();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { items: [], total: 4 },
      { items: [], total: 6 },
    ]);
  });

  it('leaves the proxy and its other subscribers working as before while no session is on', async () => {
    const requests = captureRequests();
    const cart = createCart();
    const heardByTheApp = vi.fn();
    const unsubscribe = subscribe(cart, heardByTheApp);
    stops.push(unsubscribe, reportValtioProxy(cart, { identify: 'Cart' }));
    cart.total = 4;
    await afterThisTurn();

    expect(snapshot(cart)).toEqual({ items: [], total: 4 });
    expect(heardByTheApp).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(0);
  });

  it('reports nothing, and throws nothing, for an object that is not a proxy', async () => {
    const requests = captureRequests();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rocketStateMcp.enable();
    const stop = reportValtioProxy({ total: 0 }, { identify: 'Cart' });
    stop();
    await untilSent();

    expect(warn).toHaveBeenCalledWith('Please use proxy object');
    expect(sentEvents(requests)).toHaveLength(0);
    warn.mockRestore();
  });

  it('takes a Valtio proxy of any shape, and nothing but an object', () => {
    const cart = createCart();

    expectTypeOf(reportValtioProxy).toBeCallableWith(cart, { identify: 'Cart' });
    expectTypeOf(reportValtioProxy).toBeCallableWith(proxyMap<string, number>(), {
      identify: 'Ratings',
    });
    expectTypeOf<number>().not.toMatchTypeOf<Parameters<typeof reportValtioProxy>[0]>();
    expectTypeOf<{ label: string }>().not.toMatchTypeOf<Parameters<typeof reportValtioProxy>[1]>();
  });
});
