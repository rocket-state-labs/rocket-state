import { describe, it, expect, vi, afterEach } from 'vitest';
import { runInNewContext } from 'node:vm';
import { restorePods } from '../src';
import { reducerPod } from '../src/reducer';
import { noteStateObjects } from '../src/reducer/stateObjects';
import { reuseUnchangedParts } from '../src/reducer/structuralDiff';

/** A reducer pod whose action is the whole next state. */
function replacingReducerPod<State>(initialState: State) {
  return reducerPod<State, State>((_state, nextState) => nextState, initialState);
}

/** What a dispatch stores when the state is `previousValue` and the reducer returns `nextValue`. */
function storeAfterReducing(previousValue: unknown, nextValue: unknown): unknown {
  const stateObjects = new WeakSet<object>();
  noteStateObjects(previousValue, stateObjects);
  return reuseUnchangedParts(previousValue, nextValue, stateObjects);
}

interface Session {
  status: string;
}

interface Allocation {
  morning: Session;
  evening: Session;
  reserved: Map<Session, number>;
  enabled: Set<Session>;
}

/** Two sessions the reducer makes equal to the one the state holds in both places. */
function importTwoSessions(order: 'fields first' | 'collections first'): Allocation {
  const waiting = { status: 'pending' };
  const allocation$ = replacingReducerPod<Allocation>({
    morning: waiting,
    evening: waiting,
    reserved: new Map(),
    enabled: new Set(),
  });
  const morning = { status: 'pending' };
  const evening = { status: 'pending' };
  const reserved = new Map([
    [morning, 7],
    [evening, 11],
  ]);
  const enabled = new Set([morning, evening]);
  allocation$.dispatch(() =>
    order === 'fields first'
      ? { morning, evening, reserved, enabled }
      : { reserved, enabled, morning, evening },
  );
  return allocation$.get();
}

afterEach(() => {
  restorePods();
});

describe('reducerPod() with two records the reducer keeps apart', () => {
  it('keeps both as keys of a Map and items of a Set when the fields come first', () => {
    const { morning, evening, reserved, enabled } = importTwoSessions('fields first');

    expect([reserved.size, enabled.size]).toEqual([2, 2]);
    expect([reserved.get(morning), reserved.get(evening)]).toEqual([7, 11]);
  });

  it('keeps both apart when the Map and the Set come first', () => {
    const { morning, evening, reserved, enabled } = importTwoSessions('collections first');

    expect([reserved.size, enabled.size]).toEqual([2, 2]);
    expect([reserved.get(morning), reserved.get(evening)]).toEqual([7, 11]);
  });

  it('stores the first as the object the state held, and the second as a copy', () => {
    const waiting = { status: 'pending' };
    const previousValue = { morning: waiting, evening: waiting };

    const result = storeAfterReducing(previousValue, {
      morning: { status: 'pending' },
      evening: { status: 'pending' },
    }) as typeof previousValue;

    expect(result.morning).toBe(waiting);
    expect(result.evening).not.toBe(waiting);
    expect(result.evening).toEqual(waiting);
  });

  it('stores a copy of an equal record next to the object of the state it equals', () => {
    const waiting = { status: 'pending' };
    const previousValue = { morning: waiting, evening: waiting };

    // (The copy comes first: the object the reducer kept is still the one stored as itself)
    const result = storeAfterReducing(previousValue, {
      evening: { status: 'pending' },
      morning: waiting,
    }) as typeof previousValue;

    expect(result.morning).toBe(waiting);
    expect(result.evening).not.toBe(waiting);
  });
});

describe('reducerPod() with a Map or a Set the reducer made', () => {
  it('keeps an equal record that a Map keyed by it comes before, and does not tell its reader', () => {
    const previous = { sku: 'rope' };
    const stock$ = replacingReducerPod({
      reserved: new Map<unknown, number>(),
      selected: previous,
    });
    const selectedReader = vi.fn();
    stock$.selected.onChange(selectedReader);
    const selected = { sku: 'rope' };

    stock$.dispatch(() => ({ reserved: new Map([[selected, 7]]), selected }));

    expect(stock$.selected.get()).toBe(previous);
    expect(stock$.reserved.get().get(previous)).toBe(7);
    expect(selectedReader).not.toHaveBeenCalled();
  });

  it('points a record that points back at its Map and Set at the stored ones', () => {
    interface Selected {
      sku: string;
      registry?: Map<unknown, unknown>;
      eligible?: Set<unknown>;
    }
    const selected: Selected = { sku: 'rope' };
    const reserved = new Map<unknown, unknown>([[selected, 7]]);
    const enabled = new Set<unknown>([selected]);
    selected.registry = reserved;
    selected.eligible = enabled;

    const result = storeAfterReducing(
      { reserved: new Map(), enabled: new Set(), selected: null },
      { reserved, enabled, selected },
    ) as { reserved: Map<unknown, unknown>; enabled: Set<unknown>; selected: Selected };

    expect(result.selected.registry).toBe(result.reserved);
    expect(result.selected.eligible).toBe(result.enabled);
    expect(result.reserved.get(result.selected)).toBe(7);
  });

  it('stores a Map and a Set that hold themselves as ones that hold themselves', () => {
    // (With a record in each, which is stored as a copy)
    const reserved = new Map<unknown, unknown>([[{ sku: 'rope' }, 7]]);
    reserved.set('registry', reserved);
    const enabled = new Set<unknown>([{ sku: 'rope' }]);
    enabled.add(enabled);

    const result = storeAfterReducing({ reserved: null, enabled: null }, { reserved, enabled }) as {
      reserved: Map<unknown, unknown>;
      enabled: Set<unknown>;
    };

    expect(result.reserved.get('registry')).toBe(result.reserved);
    expect(result.enabled.has(result.enabled)).toBe(true);
  });

  it("stores a copy: what is done to the reducer's Map later does not reach the state", () => {
    const stock$ = replacingReducerPod({ stock: new Map<string, number>() });
    const nextStock = new Map([['north', 12]]);

    stock$.dispatch(() => ({ stock: nextStock }));
    nextStock.set('south', 3);

    expect([...stock$.stock.get()]).toEqual([['north', 12]]);
  });

  it('stores a Map of another realm as a Map', () => {
    const foreignMap = runInNewContext('new Map([["rope", { count: 7 }]])') as Map<string, unknown>;

    const result = storeAfterReducing({ stock: null }, { stock: foreignMap }) as {
      stock: Map<string, unknown>;
    };

    expect(result.stock).not.toBe(foreignMap);
    expect(result.stock).toBeInstanceOf(Map);
    expect(result.stock.get('rope')).toEqual({ count: 7 });
  });

  it('stores a Map with a field of its own as it is, also one that stands where the prototype has a getter', () => {
    const record = { sku: 'rope' };
    const stock = new Map([['rope', 7]]);
    Object.defineProperty(stock, 'size', { value: 'pallets', enumerable: true });
    Object.defineProperty(stock, 'selected', { value: record });

    const result = storeAfterReducing(
      { stock: null, selected: { sku: 'rope' } },
      { stock, selected: record },
    ) as { stock: Map<string, number>; selected: object };

    expect(result.stock).toBe(stock);
    expect(result.selected).toBe(record);
  });

  it('stores a Set that names itself (Symbol.toStringTag) as it is', () => {
    const tags = new Set(['north']);
    Object.defineProperty(tags, Symbol.toStringTag, { value: 'Object' });

    const result = storeAfterReducing({ tags: null }, { tags }) as { tags: Set<string> };

    expect(result.tags).toBe(tags);
  });
});

describe('reducerPod() with an instance of a subclass of Map or Set', () => {
  interface Product {
    sku: string;
  }

  class WarehouseStock extends Map<Product, number> {
    #packSize = 4;

    available(product: Product): number {
      return (this.get(product) ?? 0) * this.#packSize;
    }
  }

  class Availability extends Set<Product> {
    #region = 'north';

    canShip(product: Product, region: string): boolean {
      return this.#region === region && this.has(product);
    }
  }

  it('stores it as the reducer made it, so methods that read private fields work', () => {
    const stock$ = replacingReducerPod<{ stock: WarehouseStock; eligible: Availability }>({
      stock: new WarehouseStock(),
      eligible: new Availability(),
    });
    const selected = { sku: 'tarp' };
    const stock = new WarehouseStock([[selected, 7]]);
    const eligible = new Availability([selected]);

    stock$.dispatch(() => ({ stock, eligible }));

    expect(stock$.stock.get()).toBe(stock);
    expect(stock$.stock.get().available(selected)).toBe(28);
    expect(stock$.eligible.get()).toBe(eligible);
    expect(stock$.eligible.get().canShip(selected, 'north')).toBe(true);
  });

  it('stores one with an own field that stands where its prototype has a getter', () => {
    class WarehouseIndex extends Map<string, number> {
      get unit(): string {
        return 'default';
      }

      constructor(unit: string, entries: Array<[string, number]>) {
        super(entries);
        Object.defineProperty(this, 'unit', { value: unit, enumerable: true });
      }
    }
    const index$ = replacingReducerPod({ stock: new WarehouseIndex('boxes', [['tarp', 1]]) });

    index$.dispatch(() => ({ stock: new WarehouseIndex('pallets', [['rope', 7]]) }));

    expect(index$.stock.get().unit).toBe('pallets');
    expect([...index$.stock.get()]).toEqual([['rope', 7]]);
  });

  it('stores an instance of a subclass of a subclass, and of one made in another realm, as they are', () => {
    class NorthStock extends WarehouseStock {}
    const north = new NorthStock();
    const foreign = runInNewContext('new (class Ledger extends Map {})([["rope", 7]])') as Map<
      string,
      number
    >;

    const result = storeAfterReducing({ north: null, foreign: null }, { north, foreign }) as {
      north: NorthStock;
      foreign: Map<string, number>;
    };

    expect(result.north).toBe(north);
    expect(result.foreign).toBe(foreign);
  });

  for (const order of ['collection first', 'record first'] as const) {
    it(`stores a record that is a key of it as that very record (${order})`, () => {
      const previous = { sku: 'rope' };
      const stock$ = replacingReducerPod<{ selected: Product; stock: WarehouseStock }>({
        selected: previous,
        stock: new WarehouseStock(),
      });
      const selectedReader = vi.fn();
      stock$.selected.onChange(selectedReader);
      const selected = { sku: 'rope' };
      const stock = new WarehouseStock([[selected, 7]]);

      stock$.dispatch(() => (order === 'record first' ? { selected, stock } : { stock, selected }));

      // (An equal record of the state would not find the entry: the record itself is stored,
      // and its reader is told)
      expect(stock$.selected.get()).toBe(selected);
      expect(stock$.stock.get().available(stock$.selected.get())).toBe(28);
      expect(selectedReader).toHaveBeenCalledTimes(1);
    });
  }

  it('stores everything a record in it holds as it is', () => {
    const shelf = { aisle: 3 };
    const selected = { sku: 'rope', shelf };
    const stock = new WarehouseStock([[selected, 7]]);

    const result = storeAfterReducing(
      { shelf: { aisle: 3 }, selected: null, stock: null },
      { shelf, selected, stock },
    ) as { shelf: object; selected: Product; stock: WarehouseStock };

    expect(result.shelf).toBe(shelf);
    expect(result.selected).toBe(selected);
  });

  it('keeps a record of the state that is a key of it apart from an equal record the reducer made', () => {
    const selected = { sku: 'rope' };
    const stock$ = replacingReducerPod<{ selected: Product; stock: WarehouseStock | null }>({
      selected,
      stock: null,
    });

    stock$.dispatch(() => ({
      selected: { sku: 'rope' },
      stock: new WarehouseStock([[selected, 7]]),
    }));

    expect(stock$.stock.get()?.get(selected)).toBe(7);
    expect(stock$.selected.get()).not.toBe(selected);
  });

  it('keeps a record that points back at it, and one that holds itself, pointing the same way', () => {
    interface Selected extends Product {
      registry?: WarehouseStock;
    }
    const selected: Selected = { sku: 'rope' };
    const stock = new WarehouseStock([[selected, 7]]);
    selected.registry = stock;
    const eligible = new Availability([selected]);
    eligible.add(eligible as unknown as Product);

    const result = storeAfterReducing(
      { selected: null, stock: null, eligible: null },
      { selected, stock, eligible },
    ) as { selected: Selected; stock: WarehouseStock; eligible: Availability };

    expect(result.selected.registry).toBe(result.stock);
    expect(result.stock.get(result.selected)).toBe(7);
    expect(result.eligible.has(result.eligible as unknown as Product)).toBe(true);
  });

  it('stores a record that a later dispatch moves out of it as it is', () => {
    const stock$ = replacingReducerPod<{ selected: Product | null; stock: WarehouseStock | null }>({
      selected: null,
      stock: null,
    });
    const selected = { sku: 'rope' };
    const stock = new WarehouseStock([[selected, 7]]);
    stock$.dispatch(() => ({ selected: null, stock }));

    stock$.dispatch(() => ({ selected, stock: null }));

    expect(stock$.selected.get()).toBe(selected);
  });

  it('stores a Map the state holds as it is, whatever the reducer does around it', () => {
    const stock = new Map([['rope', 7]]);
    const stock$ = replacingReducerPod({ stock, revision: 1 });

    stock$.dispatch(() => ({ stock, revision: 2 }));

    expect(stock$.stock.get()).toBe(stock);
  });

  it('walks a Map subclass of the state with the built-in forEach', () => {
    class Hidden extends Map<string, unknown> {
      override forEach(): void {
        throw new Error('not this forEach');
      }
    }
    const record = { id: 'north' };
    const previousValue = { index: new Hidden([['north', record]]), selected: null };

    const result = storeAfterReducing(previousValue, {
      index: previousValue.index,
      selected: record,
    }) as { selected: unknown };

    expect(result.selected).toBe(record);
  });
});
