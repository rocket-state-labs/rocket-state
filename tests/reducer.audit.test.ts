import { describe, it, expect, afterEach } from 'vitest';
import { runInNewContext } from 'node:vm';
import {
  liftoff,
  origin,
  pod,
  persist,
  restorePods,
  satellite,
  type InstrumentationEvent,
} from '../src';
import { reducerPod } from '../src/reducer';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

afterEach(() => {
  setInstrumentationListener(undefined);
  restorePods();
});

interface StockRecord {
  sku: string;
  bins: number;
}

/** A reducer pod whose action is the whole next state. */
function replacingReducerPod<State>(initialState: State) {
  return reducerPod<State, State>((_state, nextState) => nextState, initialState);
}

/** Ways a part of the state can hold a record without being that record. */
const owners: Record<
  string,
  { wrap: (record: StockRecord) => unknown; read: (owner: unknown) => unknown }
> = {
  'an object': {
    wrap: (record) => ({ live: record }),
    read: (owner) => (owner as { live: unknown }).live,
  },
  'a list': { wrap: (record) => [record], read: (owner) => (owner as unknown[])[0] },
  'a list in an object': {
    wrap: (record) => ({ page: [record] }),
    read: (owner) => (owner as { page: unknown[] }).page[0],
  },
  'the keys of a Map': {
    wrap: (record) => new Map([[record, 'active']]),
    read: (owner) => [...(owner as Map<unknown, unknown>).keys()][0],
  },
  'the values of a Map': {
    wrap: (record) => new Map([['active', record]]),
    read: (owner) => (owner as Map<unknown, unknown>).get('active'),
  },
  'a Set': {
    wrap: (record) => new Set([record]),
    read: (owner) => [...(owner as Set<unknown>)][0],
  },
};

interface Edit {
  draft: StockRecord;
  owner: unknown;
  status: string;
}

describe('an equal draft beside the record an unchanged part still holds', () => {
  for (const [ownerName, { wrap, read }] of Object.entries(owners)) {
    for (const ownerFirst of [false, true]) {
      it(`is another object, and its readers are told, when the record is in ${ownerName}${ownerFirst ? ' (owner first)' : ''}`, () => {
        const record = { sku: 'rope', bins: 7 };
        const owner = wrap(record);
        const pack = (draft: StockRecord, kept: unknown, status: string): Edit =>
          ownerFirst ? ({ owner: kept, draft, status } as Edit) : { draft, owner: kept, status };
        const edit$ = reducerPod<Edit, { type: 'BEGIN' }>(
          (state) => pack({ ...state.draft }, state.owner, 'editing'),
          pack(record, owner, 'published'),
        );
        let draftChanges = 0;
        edit$.draft.onChange(() => draftChanges++);

        edit$.dispatch((type) => ({ type: type.BEGIN }));

        expect(edit$.owner.get()).toBe(owner);
        expect(read(edit$.owner.get())).toBe(record);
        expect(edit$.draft.get()).not.toBe(record);
        expect(edit$.draft.get()).toEqual(record);
        expect(draftChanges).toBe(1);
      });
    }
  }

  it('is another object when the record and its owner came from an earlier dispatch', () => {
    const edit$ = replacingReducerPod<{ draft: StockRecord | null; owner: unknown }>({
      draft: null,
      owner: null,
    });
    const record = { sku: 'rope', bins: 7 };
    edit$.dispatch(() => ({ draft: record, owner: { live: record } }));
    const stored = edit$.get();
    expect(stored.draft).toBe((stored.owner as { live: StockRecord }).live);

    edit$.dispatch(() => ({ draft: { ...stored.draft! }, owner: stored.owner }));

    expect(edit$.owner.get()).toBe(stored.owner);
    expect(edit$.draft.get()).not.toBe(stored.draft);
  });

  it('is another object when the reducer moved the owner to another place', () => {
    const record = { sku: 'rope', bins: 7 };
    const owner = { live: record };
    const edit$ = replacingReducerPod<Record<string, unknown>>({ draft: record, owner });

    edit$.dispatch(() => ({ draft: { ...record }, archive: owner }));

    expect(edit$.get().archive).toBe(owner);
    expect(edit$.get().draft).not.toBe(record);
  });

  it('keeps its object when the unchanged part holds another record', () => {
    const record = { sku: 'rope', bins: 7 };
    const owner = { live: { sku: 'tarp', bins: 2 } };
    const edit$ = replacingReducerPod({ draft: record, owner, status: 'published' });
    let draftChanges = 0;
    edit$.draft.onChange(() => draftChanges++);

    edit$.dispatch(() => ({ draft: { ...record }, owner, status: 'editing' }));

    expect(edit$.draft.get()).toBe(record);
    expect(draftChanges).toBe(0);
  });

  it('keeps its object when the owner is the record itself, in another place', () => {
    const record = { sku: 'rope', bins: 7 };
    const edit$ = replacingReducerPod({ draft: record, owner: record });

    edit$.dispatch(() => ({ draft: { ...record }, owner: record }));

    // The record is stored as it is in `owner`, so the draft is a copy
    expect(edit$.owner.get()).toBe(record);
    expect(edit$.draft.get()).not.toBe(record);
  });

  it('is a copy with what changed when the draft differs from the record', () => {
    const record = { sku: 'rope', bins: 7 };
    const edit$ = replacingReducerPod({ draft: record, owner: { live: record } });

    edit$.dispatch((): { draft: StockRecord; owner: { live: StockRecord } } => ({
      draft: { ...record, bins: 8 },
      owner: edit$.owner.get(),
    }));

    expect(edit$.draft.bins.get()).toBe(8);
    expect(edit$.owner.live.get()).toBe(record);
  });
});

/** A `Map` with a field whose getter counts its calls, and throws until it is allowed to answer. */
function shipmentIndex(record: StockRecord, calls: { count: number; allowed: boolean }) {
  const index = new Map([[record, 7]]);
  Object.defineProperty(index, 'summary', {
    get() {
      calls.count++;
      if (!calls.allowed) {
        throw new Error('not available yet');
      }
      return `${index.size} shipment`;
    },
  });
  return index as Map<StockRecord, number> & { readonly summary: string };
}

describe('a dispatch calls no getter', () => {
  it('of a Map the reducer returns with a getter of its own', () => {
    const calls = { count: 0, allowed: false };
    const selected = { sku: 'tarp', bins: 1 };
    const index = shipmentIndex(selected, calls);
    const store$ = replacingReducerPod<{
      selected: StockRecord | null;
      index: Map<StockRecord, number>;
    }>({
      selected: null,
      index: new Map(),
    });

    store$.dispatch(() => ({ selected, index }));

    expect(calls.count).toBe(0);
    expect(store$.index.get().get(store$.selected.get()!)).toBe(7);
    calls.allowed = true;
    expect((store$.index.get() as typeof index).summary).toBe('1 shipment');
  });

  it('of a Map the state was created with', () => {
    const calls = { count: 0, allowed: false };
    const selected = { sku: 'rope', bins: 1 };
    const store$ = reducerPod<
      { index: Map<StockRecord, number>; loaded: boolean },
      { type: 'LOAD' }
    >((state) => ({ ...state, loaded: true }), {
      index: shipmentIndex(selected, calls),
      loaded: false,
    });

    store$.dispatch((type) => ({ type: type.LOAD }));

    expect(calls.count).toBe(0);
    expect(store$.loaded.get()).toBe(true);
  });

  it('while it looks for the record an equal copy might take', () => {
    let calls = 0;
    const record = { sku: 'rope', bins: 7 };
    const owner = Object.defineProperty({ live: record }, 'label', {
      get: () => {
        calls++;
        return 'rope';
      },
    });
    const store$ = replacingReducerPod<Record<string, unknown>>({ draft: record, owner });

    store$.dispatch(() => ({ draft: { ...record }, owner }));

    expect(calls).toBe(0);
    expect(store$.get().draft).not.toBe(record);
  });
});

/** A plain object with a field `label` whose getter counts its calls. */
function labelledSummary(fields: Record<string, unknown>, calls: { count: number }) {
  return Object.defineProperty(fields, 'label', {
    get: () => {
      calls.count++;
      return 'rope';
    },
    enumerable: true,
  }) as Record<string, unknown>;
}

describe('a getter on a plain object or list the reducer made', () => {
  it('is read at the dispatch that stores it, and the state holds what it gave', () => {
    const calls = { count: 0 };
    const summary = labelledSummary({ sku: 'rope' }, calls);
    const store$ = replacingReducerPod<{ summary: unknown }>({ summary: null });

    store$.dispatch(() => ({ summary }));

    // (Once by the copy and once by the comparison)
    expect(calls.count).toBe(2);
    expect(store$.get().summary).not.toBe(summary);
    expect(Object.getOwnPropertyDescriptor(store$.get().summary, 'label')).toMatchObject({
      value: 'rope',
    });
  });

  it('is not read again by a later dispatch that keeps the object as it is', () => {
    const calls = { count: 0 };
    const store$ = replacingReducerPod<Record<string, unknown>>({ summary: null, loaded: false });
    store$.dispatch(() => ({ summary: labelledSummary({ sku: 'rope' }, calls), loaded: false }));
    const callsWhenStored = calls.count;

    store$.dispatch(() => ({ ...store$.get(), loaded: true }));

    expect(calls.count).toBe(callsWhenStored);
  });

  it('is read in a position of a list, and the list holds what it gave', () => {
    let calls = 0;
    const rows: unknown[] = [{ sku: 'rope' }];
    Object.defineProperty(rows, 1, {
      get: () => {
        calls++;
        return { sku: 'tarp' };
      },
      enumerable: true,
    });
    const store$ = replacingReducerPod<{ rows: unknown[] }>({ rows: [] });

    store$.dispatch(() => ({ rows }));

    expect(calls).toBe(2);
    expect(store$.get().rows).not.toBe(rows);
    expect(store$.get().rows).toEqual([{ sku: 'rope' }, { sku: 'tarp' }]);
  });
});

/** Every object `value` holds, itself included (plain objects and lists only). */
function plainObjectsIn(value: unknown, found = new Set<unknown>()): Set<unknown> {
  if (typeof value !== 'object' || value === null || found.has(value)) {
    return found;
  }
  found.add(value);
  Reflect.ownKeys(value).forEach((key) => plainObjectsIn((value as Fields)[key], found));
  return found;
}

type Fields = Record<string | symbol, unknown>;

describe('the state never holds an object the reducer made', () => {
  it('at the root or below it, for a result that shares nothing with the state', () => {
    const next = { order: { sku: 'boot', lines: [{ quantity: 2 }] } };
    const store$ = replacingReducerPod<unknown>({ order: { sku: 'rope', lines: [] } });

    store$.dispatch(() => next as never);

    const made = plainObjectsIn(next);
    expect([...plainObjectsIn(store$.get())].filter((object) => made.has(object))).toEqual([]);
    expect(store$.get()).toEqual(next);
  });

  it('for a list with an empty slot, which the copy keeps', () => {
    const rows = [{ sku: 'rope' }, , { sku: 'tarp' }];
    const store$ = replacingReducerPod<unknown[]>([]);

    store$.dispatch(() => rows);

    expect(store$.get()).not.toBe(rows);
    expect(1 in store$.get()).toBe(false);
    expect(store$.get()).toHaveLength(3);
  });

  it('for a result that contains itself', () => {
    const next: Record<string, unknown> = { address: { postcode: '19103' } };
    next.self = next;
    const store$ = replacingReducerPod<Record<string, unknown>>({});

    store$.dispatch(() => next);

    expect(store$.get()).not.toBe(next);
    expect(store$.get().self).toBe(store$.get());
  });
});

describe('a getter on a plain object the state was created with', () => {
  it('is read like a field when a result is compared with it, and an equal result keeps the object', () => {
    const calls = { count: 0 };
    const summary = labelledSummary({ sku: 'rope' }, calls);
    const store$ = replacingReducerPod<{ summary: Record<string, unknown> }>({ summary });
    let summaryChanges = 0;
    store$.summary.onChange(() => summaryChanges++);

    store$.dispatch(() => ({ summary: { sku: 'rope', label: 'rope' } }));

    expect(calls.count).toBe(1);
    expect(store$.summary.get()).toBe(summary);
    expect(summaryChanges).toBe(0);
  });

  it('that throws makes the dispatch throw, and the state stays as it was', () => {
    const summary = Object.defineProperty({ sku: 'rope' }, 'label', {
      get: () => {
        throw new Error('not available yet');
      },
      enumerable: true,
    });
    const store$ = replacingReducerPod<{ summary: Record<string, unknown> }>({ summary });

    expect(() => store$.dispatch(() => ({ summary: { sku: 'tarp', label: 'tarp' } }))).toThrow(
      'not available yet',
    );

    expect(store$.summary.get()).toBe(summary);
  });
});

interface Order {
  quantity: number;
  delivery: { postcode: string };
}

/** A reducer pod whose action is the whole next state, and what its one middleware is handed. */
function observedReducerPod<State>(initialState: State) {
  const handed: Array<{ previous: State; next: State }> = [];
  const pod$ = reducerPod<State, State>((_state, nextState) => nextState, initialState, {
    middleware: [(_action, previous, next) => void handed.push({ previous, next })],
  });
  return { pod$, handed };
}

describe('what middleware is handed as nextState', () => {
  it("is, for a part the store kept, the store's object, and not the copy the reducer rebuilt", () => {
    const delivery = { postcode: '19103' };
    const { pod$, handed } = observedReducerPod({ quantity: 1, delivery });
    const rebuilt = { ...delivery };

    pod$.dispatch(() => ({ quantity: 3, delivery: rebuilt }));

    expect(handed[0]!.next.delivery).toBe(delivery);
    expect(handed[0]!.next.delivery).toBe(handed[0]!.previous.delivery);
    expect(handed[0]!.next.quantity).toBe(3);
  });

  it('is, for a result that keeps nothing, what the reducer returned, at the root and below it', () => {
    const { pod$, handed } = observedReducerPod({ order: { sku: 'rope' } });
    const order = { sku: 'boot' };
    const next = { order };

    pod$.dispatch(() => next);

    expect(handed[0]!.next).toBe(next);
    expect(handed[0]!.next.order).toBe(order);
    expect(pod$.get()).not.toBe(next);
  });

  it("is a copy of what the reducer returned when a part of it is the store's, holding the reducer's other parts", () => {
    const address = { postcode: '19103' };
    const { pod$, handed } = observedReducerPod({ address, note: { text: 'old' } });
    const note = { text: 'new' };
    const next = { address: { ...address }, note };

    pod$.dispatch(() => next);

    expect(handed[0]!.next).not.toBe(next);
    expect(handed[0]!.next).not.toBe(pod$.get());
    expect(handed[0]!.next.address).toBe(address);
    expect(handed[0]!.next.note).toBe(note);
  });

  it('is changed by a middleware without changing the state or what DevTools shows', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const orders$ = reducerPod<
      { delivery: { zone?: string; method: string } },
      { type: 'ZONE'; zone: string }
    >(
      (_state, action) => ({ delivery: { zone: action.zone, method: 'ground' } }),
      { delivery: { zone: 'west', method: 'ground' } },
      {
        identify: 'Orders',
        middleware: [(_action, _previous, next) => void delete next.delivery.zone],
      },
    );

    orders$.dispatch((type) => ({ type: type.ZONE, zone: 'east' }));

    expect(orders$.get()).toEqual({ delivery: { zone: 'east', method: 'ground' } });
    expect(events.find((event) => event.source === 'reducerPod')!.value).toEqual({
      delivery: { zone: 'east', method: 'ground' },
    });
  });

  it('holds an object the reducer put in two places as one object', () => {
    const { pod$, handed } = observedReducerPod<Record<string, unknown>>({ kept: { id: 'k' } });
    const kept = pod$.get().kept;
    const shared = { id: 'shared', kept };

    pod$.dispatch(() => ({ first: shared, second: [shared], kept }));

    const next = handed[0]!.next as { first: unknown; second: unknown[] };
    expect((next.second as unknown[])[0]).toBe(next.first);
    expect(next.first).toBe(shared);
    expect((next.first as { kept: unknown }).kept).toBe(kept);
  });

  it('keeps the empty slots of a list', () => {
    const kept = { sku: 'rope' };
    const { pod$, handed } = observedReducerPod<unknown[]>([kept]);

    pod$.dispatch(() => [{ ...kept }, , { sku: 'tarp' }]);

    expect(handed[0]!.next[0]).toBe(kept);
    expect(1 in handed[0]!.next).toBe(false);
    expect(handed[0]!.next).toHaveLength(3);
  });

  it('is the state that was stored when the result has an object that leads back to itself', () => {
    const { pod$, handed } = observedReducerPod<Record<string, unknown>>({});
    const loop: Record<string, unknown> = { label: 'loop' };
    loop.inner = { loop };

    pod$.dispatch(() => ({ loop, outside: { inner: loop.inner } }));

    expect(handed[0]!.next).toBe(pod$.get());
    expect((pod$.get() as { loop: { inner: { loop: unknown } } }).loop.inner.loop).toBe(
      pod$.get().loop,
    );
  });

  it('is the state itself when the reducer returns the state', () => {
    const { pod$, handed } = observedReducerPod({ count: 1 });

    pod$.dispatch(() => pod$.get());

    expect(handed[0]!.next).toBe(pod$.get());
  });

  it('is worked out by no walk when the pod has no middleware', () => {
    // Checked by reading the code: `reuseUnchangedParts` is given no `handOn` then, and
    // `handOnToMiddleware` is called only through it. What can be seen: a getter of an
    // object the reducer made is read only by the store's copy and its comparison.
    const calls = { count: 0 };
    const store$ = replacingReducerPod<{ summary: unknown }>({ summary: null });

    store$.dispatch(() => ({ summary: labelledSummary({ sku: 'rope' }, calls) }));

    expect(calls.count).toBe(2);
  });

  it('is reported to DevTools as the state that was stored', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const order$ = reducerPod<Order, { type: 'QUANTITY'; quantity: number }>(
      (state, action) => ({ ...state, quantity: action.quantity }),
      { quantity: 1, delivery: { postcode: '19103' } },
      { identify: 'Orders', middleware: [() => undefined] },
    );

    order$.dispatch((type) => ({ type: type.QUANTITY, quantity: 3 }));

    expect(events.find((event) => event.source === 'reducerPod')!.value).toBe(order$.get());
  });
});

describe('the function that builds the action', () => {
  it('runs inside the launch of the dispatch: what it writes reaches readers with the state', () => {
    const pending$ = pod(false);
    const orders$ = reducerPod<number, { type: 'SUBMIT'; count: number }>(
      (_state, action) => action.count,
      0,
    );
    const views: Array<[boolean, number]> = [];
    satellite(() => {
      views.push([pending$.get(), orders$.get()]);
    });

    orders$.dispatch((type) => {
      pending$.set(true);
      return { type: type.SUBMIT, count: 1 };
    });

    expect(views).toEqual([
      [false, 0],
      [true, 1],
    ]);
  });

  it('writes under the origin of the dispatch', () => {
    const events: InstrumentationEvent[] = [];
    listenForDevToolsEvents((event) => events.push(event));
    const pending$ = pod(false, { identify: 'Pending' });
    const orders$ = reducerPod<number, { type: 'SUBMIT' }>((count) => count + 1, 0, {
      identify: 'Orders',
    });

    orders$.dispatch((type) => {
      pending$.set(true);
      return { type: type.SUBMIT };
    }, origin('Submit order'));

    expect(events.map((event) => [event.source, event.origin])).toEqual([
      ['pod', 'Submit order'],
      ['reducerPod', 'Submit order'],
    ]);
  });

  it('that throws leaves its own writes, which reach their readers, and dispatches nothing', () => {
    const pending$ = pod(false);
    const orders$ = reducerPod<number, { type: 'SUBMIT' }>((count) => count + 1, 0);
    const seen: boolean[] = [];
    pending$.onChange((pending) => seen.push(pending));

    expect(() =>
      orders$.dispatch(() => {
        pending$.set(true);
        throw new Error('no action');
      }),
    ).toThrow('no action');

    expect(pending$.get()).toBe(true);
    expect(seen).toEqual([true]);
    expect(orders$.get()).toBe(0);
  });

  it('may dispatch, and the outer reducer is given the state the inner dispatch made', () => {
    const counter$ = reducerPod<number, { type: 'ADD'; amount: number }>(
      (count, action) => count * 10 + action.amount,
      0,
    );

    counter$.dispatch((type) => {
      counter$.dispatch((innerType) => ({ type: innerType.ADD, amount: 1 }));
      return { type: type.ADD, amount: 2 };
    });

    expect(counter$.get()).toBe(12);
  });
});

describe('a reducer pod mirrored into a persisted pod by its middleware', () => {
  it('writes nothing to storage when it dispatches the value storage just loaded', async () => {
    const saved = JSON.stringify({ sku: 'boot', quantity: 2 });
    const writes: string[] = [];
    let finishLoading: (text: string) => void = () => undefined;
    const stored$ = pod(
      { sku: '', quantity: 0 },
      {
        restorable: false,
        persist: persist({
          key: 'checkout',
          storage: {
            getItem: () => new Promise<string>((resolve) => (finishLoading = resolve)),
            setItem: (_key: string, text: string) => void writes.push(text),
            removeItem: () => undefined,
          },
        }),
      },
    );
    type Checkout = { sku: string; quantity: number };
    const order$ = reducerPod<Checkout, { type: 'loaded'; value: Checkout }>(
      (_state, action) => action.value,
      stored$.peek(),
      { middleware: [(_action, _previous, next) => stored$.set(next)] },
    );
    const loaded = liftoff(stored$.isHydrated).then(() =>
      order$.dispatch((type) => ({ type: type.loaded, value: stored$.peek() })),
    );

    finishLoading(saved);
    await loaded;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(order$.get()).toEqual(stored$.peek());
    expect(writes).toEqual([]);
  });
});

/** Gives `target` a `Symbol.toStringTag` getter that counts its calls and throws. */
function withThrowingTag<Target extends object>(target: Target, calls: { count: number }): Target {
  return Object.defineProperty(target, Symbol.toStringTag, {
    get: () => {
      calls.count++;
      throw new Error('the label loads later');
    },
  });
}

describe('a display name the reducer does not ask for', () => {
  it('is never read from a Map the reducer keeps, as a tag getter', () => {
    const calls = { count: 0 };
    const record = { name: 'Rope' };
    const stock = withThrowingTag(new Map([[record, 7]]), calls);
    const inventory$ = reducerPod<{ stock: Map<object, number>; open: boolean }, { type: 'OPEN' }>(
      (state) => ({ ...state, open: true }),
      { stock, open: false },
    );

    inventory$.dispatch((type) => ({ type: type.OPEN }));

    expect(calls.count).toBe(0);
    expect(inventory$.open.get()).toBe(true);
    expect(inventory$.stock.get()).toBe(stock);
  });

  it('is never read from a Map the reducer returns, as a tag getter, and the Map is kept as it is', () => {
    const calls = { count: 0 };
    const record = { name: 'Rope' };
    const stock = withThrowingTag(new Map([[record, 7]]), calls);
    const inventory$ = replacingReducerPod<{ stock: Map<object, number> | null; record: unknown }>({
      stock: null,
      record: null,
    });

    inventory$.dispatch(() => ({ stock, record }));

    expect(calls.count).toBe(0);
    expect(inventory$.stock.get()).toBe(stock);
    expect(inventory$.stock.get()!.get(inventory$.record.get() as object)).toBe(7);
  });

  it('is never read from a Set, as a tag getter', () => {
    const calls = { count: 0 };
    const tags = withThrowingTag(new Set(['rope']), calls);
    const inventory$ = reducerPod<{ tags: Set<string>; open: boolean }, { type: 'OPEN' }>(
      (state) => ({ ...state, open: true }),
      { tags, open: false },
    );

    inventory$.dispatch((type) => ({ type: type.OPEN }));

    expect(calls.count).toBe(0);
    expect(inventory$.tags.get()).toBe(tags);
  });

  it('is never read from a class instance, as a tag getter', () => {
    const calls = { count: 0 };
    class Shelf {
      constructor(readonly aisle: string) {}
    }
    const shelf = withThrowingTag(new Shelf('north'), calls);
    const inventory$ = reducerPod<{ shelf: Shelf; open: boolean }, { type: 'OPEN' }>(
      (state) => ({ ...state, open: true, shelf: state.shelf }),
      { shelf, open: false },
    );

    inventory$.dispatch((type) => ({ type: type.OPEN }));
    inventory$.dispatch(() => ({ type: 'OPEN' }));

    expect(calls.count).toBe(0);
    expect(inventory$.shelf.get()).toBe(shelf);
  });

  it('is never read from a Map that has a getter named constructor', () => {
    let calls = 0;
    const stock = Object.defineProperty(new Map([[{ name: 'Rope' }, 7]]), 'constructor', {
      get: () => {
        calls++;
        return Map;
      },
    });
    const inventory$ = reducerPod<{ stock: Map<object, number>; open: boolean }, { type: 'OPEN' }>(
      (state) => ({ ...state, open: true }),
      { stock, open: false },
    );

    inventory$.dispatch((type) => ({ type: type.OPEN }));

    expect(calls).toBe(0);
    expect(inventory$.stock.get()).toBe(stock);
  });

  it('tells a Map of another realm by what it does, and keeps a class instance of another realm as it is', () => {
    const { stock, shelf } = runInNewContext(
      'const stock = new Map([["rope", 7]]); class Shelf {}; ({ stock, shelf: new Shelf() })',
    ) as { stock: Map<string, number>; shelf: object };
    const inventory$ = replacingReducerPod<{ stock: unknown; shelf: unknown }>({
      stock: null,
      shelf: null,
    });

    inventory$.dispatch(() => ({ stock, shelf }));

    expect(inventory$.stock.get()).not.toBe(stock);
    expect((inventory$.stock.get() as Map<string, number>).get('rope')).toBe(7);
    expect(inventory$.shelf.get()).toBe(shelf);
  });

  it('is never read from a Map the state was created with, at the first dispatch', () => {
    const calls = { count: 0 };
    const stock = withThrowingTag(new Map([[{ name: 'Rope' }, 7]]), calls);
    const inventory$ = replacingReducerPod<{ stock: Map<object, number>; open: boolean }>({
      stock,
      open: false,
    });

    inventory$.dispatch(() => ({ stock: new Map(), open: true }));

    expect(calls.count).toBe(0);
  });

  it("does not make a Map that calls itself 'Object' or 'Array' anything but a Map", () => {
    for (const name of ['Object', 'Array']) {
      const record = { name: 'Rope' };
      const stock = Object.defineProperty(new Map([[record, 7]]), Symbol.toStringTag, {
        get: () => name,
      });
      const inventory$ = replacingReducerPod<{ stock: unknown; record: unknown }>({
        stock: null,
        record: null,
      });

      inventory$.dispatch(() => ({ stock, record }));

      // (A field of its own: kept as it is, and what it holds pinned)
      expect(inventory$.stock.get()).toBe(stock);
      expect((inventory$.stock.get() as Map<unknown, number>).get(inventory$.record.get())).toBe(7);
    }
  });

  it('does not make a Map with no fields of its own that calls itself Object anything but a copied Map', () => {
    const record = { name: 'Rope' };
    const stock = new Map([[record, 7]]);
    const ownTag = Object.getOwnPropertyDescriptor(Map.prototype, Symbol.toStringTag)!;
    Object.defineProperty(Map.prototype, Symbol.toStringTag, {
      get: () => 'Object',
      configurable: true,
    });
    try {
      const inventory$ = replacingReducerPod<{ stock: unknown; record: unknown }>({
        stock: null,
        record: null,
      });

      inventory$.dispatch(() => ({ stock, record }));

      const stored = inventory$.stock.get() as Map<unknown, number>;
      expect(stored).not.toBe(stock);
      expect(stored.get(inventory$.record.get())).toBe(7);
    } finally {
      Object.defineProperty(Map.prototype, Symbol.toStringTag, ownTag);
    }
  });
});
