import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import { proxy, snapshot, subscribe } from 'valtio/vanilla';
import type { proxyMap } from 'valtio/utils';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import { labelsAndEndings } from './helpers/labelEndings';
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
  vi.restoreAllMocks();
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
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { cart: { items: [], total: 0 }, open: true },
      { items: [], total: 0 },
      { cart: { items: [], total: 4 }, open: true },
      { items: [], total: 4 },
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
    stop();
    await afterThisTurn();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart ended']);
  });

  it('lets the one of two proxies under a label that changed last hold it, and the end of the other tell the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    const firstCart = createCart();
    const secondCart = createCart();
    const stopFirst = reportValtioProxy(firstCart, { identify: 'Cart' });
    stops.push(reportValtioProxy(secondCart, { identify: 'Cart' }));
    firstCart.total = 4;
    secondCart.total = 6;
    await afterThisTurn();
    stopFirst();
    await afterThisTurn();

    expect(labelsAndEndings(requests)).toEqual(['Cart', 'Cart', 'Cart', 'Cart']);
    expect(sentEvents(requests).map((event) => (event.value as CartState).total)).toEqual([
      0, 0, 4, 6,
    ]);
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
    // (Valtio 1.0.0 to 1.2.4 throw "Please use proxy object"; later releases warn it, then throw)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rocketStateMcp.enable();
    const stop = reportValtioProxy({ total: 0 }, { identify: 'Cart' });
    stop();
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(0);
    warn.mockRestore();
  });

  it('takes a Valtio proxy of any shape, and nothing but an object', () => {
    const cart = createCart();

    expectTypeOf(reportValtioProxy).toBeCallableWith(cart, { identify: 'Cart' });
    expectTypeOf<ReturnType<typeof proxyMap<string, number>>>().toMatchTypeOf<
      Parameters<typeof reportValtioProxy>[0]
    >();
    expectTypeOf<number>().not.toMatchTypeOf<Parameters<typeof reportValtioProxy>[0]>();
    expectTypeOf<{ label: string }>().not.toMatchTypeOf<Parameters<typeof reportValtioProxy>[1]>();
  });
});
