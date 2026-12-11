import { describe, it, expect, vi, afterEach } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
import { synced, type ObservablePersistPlugin } from '@legendapp/state-v3/sync';
import { rocketStateMcp } from '../src/adapters';
import { reportLegendObservable } from '../src/adapters/legend-state';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** Where the two versions of Legend-State differ in what the adapter reports. */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * A persistence plugin that keeps its tables in memory and loads them a moment after
 * it is asked, as one that reads a device's storage does.
 */
function createMemoryPersistence(tables: Record<string, unknown>): ObservablePersistPlugin {
  return {
    loadTable: () => wait(5),
    // (Legend-State's type lets the caller name what a table holds)
    getTable: <Table>(table: string) => tables[table] as Table,
    getMetadata: () => ({}),
    set: () => {},
    setMetadata: () => {},
    deleteTable: () => {},
    deleteMetadata: () => {},
  };
}

describe(`reportLegendObservable with Legend-State 3 only (${legendStateV3Version})`, () => {
  it('names `sync` as the origin of what a sync plugin loaded from the remote', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart$ = legendStateV3.observable(
      synced({
        initial: { items: [] as string[] },
        get: async () => {
          await wait(5);
          return { items: ['tea'] };
        },
      }),
    );
    stops.push(reportLegendObservable(cart$, { identify: 'Cart' }));
    await wait(30);
    cart$.items.push('cake');
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.value, event.origin ?? 'the app'])).toEqual([
      [{ items: [] }, 'the app'],
      [{ items: ['tea'] }, 'sync'],
      [{ items: ['tea', 'cake'] }, 'the app'],
    ]);
  });

  it('names `persist` as the origin of what a persistence plugin loaded', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart$ = legendStateV3.observable(
      synced({
        initial: { items: [] as string[] },
        persist: { name: 'cart', plugin: createMemoryPersistence({ cart: { items: ['saved'] } }) },
      }),
    );
    stops.push(reportLegendObservable(cart$, { identify: 'Cart' }));
    await wait(30);

    expect(sentEvents(requests).map((event) => [event.value, event.origin])).toEqual([
      [{ items: [] }, undefined],
      [{ items: ['saved'] }, 'persist'],
    ]);
  });

  it('activates an observable made of a function as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const loadSettings = vi.fn(() => ({ theme: 'dark' }));
    const settings$ = legendStateV3.observable(loadSettings);
    expect(loadSettings).not.toHaveBeenCalled();

    stops.push(reportLegendObservable(settings$, { identify: 'Settings' }));
    await untilSent();

    expect(loadSettings).toHaveBeenCalledTimes(1);
    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ theme: 'dark' }]);
  });

  it('activates it as it is connected even while no session is on', () => {
    const requests = captureRequests();
    const loadSettings = vi.fn(() => ({ theme: 'dark' }));
    const settings$ = legendStateV3.observable(loadSettings);
    stops.push(reportLegendObservable(settings$, { identify: 'Settings' }));

    expect(loadSettings).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(0);
  });

  it('reports a `linked()` observable as holding nothing, then what its `get` gave', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const profile$ = legendStateV3.observable(
      legendStateV3.linked({
        get: async () => {
          await wait(5);
          return { name: 'Ada' };
        },
      }),
    );
    stops.push(reportLegendObservable(profile$, { identify: 'Profile' }));
    await wait(30);

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { __type: 'Undefined' },
      { name: 'Ada' },
    ]);
  });

  it('reports a function inside the observable as a function until something reads it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendStateV3.observable({
      price: 2,
      quantity: 3,
      total: (): number => shop$.price.get() * shop$.quantity.get(),
    });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    shop$.quantity.set(4);
    expect(shop$.total.get()).toBe(8);
    shop$.quantity.set(5);
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { price: 2, quantity: 3, total: { __type: 'Function', value: 'total' } },
      { price: 2, quantity: 4, total: { __type: 'Function', value: 'total' } },
      { price: 2, quantity: 4, total: 8 },
      { price: 2, quantity: 5, total: 10 },
    ]);
  });

  it('reports another observable placed inside it by that observable’s value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const prices$ = legendStateV3.observable({ tea: 2 });
    const shop$ = legendStateV3.observable({
      prices: prices$,
      doubleTea: legendStateV3.computed(() => prices$.tea.get() * 2),
    });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    prices$.tea.set(3);
    await untilSent();

    const values = sentEvents(requests).map((event) => event.value);
    expect(values[0]).toEqual({ prices: { tea: 2 }, doubleTea: 4 });
    expect(values[values.length - 1]).toEqual({ prices: { tea: 3 }, doubleTea: 6 });
  });

  it('reports a promise inside the observable by its value only once something reads it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const account$ = legendStateV3.observable({
      user: Promise.resolve({ name: 'Ada' }),
    });
    stops.push(reportLegendObservable(account$, { identify: 'Account' }));
    await wait(10);
    expect(sentEvents(requests)).toHaveLength(1);

    account$.user.peek();
    await wait(10);
    const values = sentEvents(requests).map((event) => event.value);
    expect(values[values.length - 1]).toEqual({ user: { name: 'Ada' } });
  });
});

/**
 * `@legendapp/state` is version 2, or a release of version 1 when one is tried: they
 * differ in what they do with a promise placed inside an observable (version 1 keeps
 * it), and with a `computed()` placed inside one (kept as the observable before 1.9.0).
 */
const [legendStateMajorVersion, legendStateMinorVersion] = legendStateV2Version
  .split('.')
  .map(Number);
const keepsComputedsPlacedInside = legendStateMajorVersion === 1 && legendStateMinorVersion < 9;

describe(`reportLegendObservable with Legend-State 1 or 2 only (${legendStateV2Version})`, () => {
  // (Version 1 never replaces such a promise by its value: the observable holds the
  // promise, and the adapter reports what it holds)
  it.skipIf(legendStateMajorVersion < 2)(
    'reports a promise inside the observable by its value as soon as it settles',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const account$ = legendStateV2.observable({
        user: Promise.resolve({ name: 'Ada' }),
      });
      stops.push(reportLegendObservable(account$, { identify: 'Account' }));
      await wait(10);

      const values = sentEvents(requests).map((event) => event.value);
      expect(values[values.length - 1]).toEqual({ user: { name: 'Ada' } });
    },
  );

  it.skipIf(legendStateMajorVersion >= 2)(
    'reports a promise inside the observable as the promise Legend-State 1 keeps there',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const account$ = legendStateV2.observable({
        user: Promise.resolve({ name: 'Ada' }),
      });
      stops.push(reportLegendObservable(account$, { identify: 'Account' }));
      await wait(10);

      // (A promise has no fields of its own to write)
      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { user: { __type: 'Promise' } },
      ]);
    },
  );

  it('activates a `computed()` as it is connected, as any listener does', () => {
    const shop$ = legendStateV2.observable({ quantity: 2 });
    const compute = vi.fn(() => shop$.quantity.get() * 2);
    const double$ = legendStateV2.computed(compute);
    stops.push(reportLegendObservable(double$, { identify: 'Double' }));

    expect(compute).toHaveBeenCalledTimes(1);
  });

  it.skipIf(keepsComputedsPlacedInside)(
    'reports a `computed()` placed inside the observable by its value',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const shop$ = legendStateV2.observable({
        price: 2,
        double: legendStateV2.computed(() => 4),
      });
      stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([{ price: 2, double: 4 }]);
    },
  );

  // (Before 1.9.0 the `computed()` stays there as an observable, as in the next test)
  it.skipIf(!keepsComputedsPlacedInside)(
    'cannot write an observable that holds a `computed()`, before Legend-State 1.9.0',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const shop$ = legendStateV2.observable({
        price: 2,
        double: legendStateV2.computed(() => 4),
      });
      stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
      await untilSent();

      expect(sentEvents(requests).map((event) => event.value)).toEqual([
        { __type: 'Unserializable' },
      ]);
    },
  );

  it('cannot write an observable that holds another observable, until it holds plain data again', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const prices$ = legendStateV2.observable({ tea: 2 });
    const shop$ = legendStateV2.observable({ prices: prices$, open: true });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    prices$.tea.set(3);
    shop$.open.set(false);
    shop$.prices.set({ tea: 4 });
    await untilSent();

    // Legend-State 1 and 2 keep the observable itself there, unlinked: `shop$.get()`
    // returns it, and a change of it is no change of `shop$`. Its keys are observables
    // too, which no value can be written of, and so nothing of `shop$` is written
    expect(shop$.peek().prices).toEqual({ tea: 4 });
    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { __type: 'Unserializable' },
      { __type: 'Unserializable' },
      { prices: { tea: 4 }, open: false },
    ]);
  });

  it('writes an observable of a primitive placed inside it as Legend-State’s own object', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const count$ = legendStateV2.observable(5);
    const shop$ = legendStateV2.observable({ count: count$ });
    stops.push(reportLegendObservable(shop$, { identify: 'Shop' }));
    await untilSent();

    // (Its fields, its node among them, and not the value it holds)
    expect(sentEvents(requests)[0].value).toEqual({
      count: expect.objectContaining({ _node: expect.any(Object) }),
    });
  });
});
