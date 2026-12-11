import { describe, it, expectTypeOf } from 'vitest';
import type {
  createAsyncAtom as storeCreateAsyncAtom,
  createAtom as storeCreateAtom,
  createStore as storeCreateStore,
} from '@xstate/store';
import {
  reportXStateStore,
  type ReportXStateStoreOptions,
  type XStateAtom,
  type XStateStore,
} from '../src/adapters/xstate';

/**
 * The stores and atoms of XState Store 4 fit the adapter's types with no cast. Nothing of
 * the library is called here, only typed, so this file loads on every release.
 */

declare const createStore: typeof storeCreateStore;
declare const createAtom: typeof storeCreateAtom;
declare const createAsyncAtom: typeof storeCreateAsyncAtom;

const createCart = () =>
  createStore({
    context: { items: [] as string[] },
    on: { add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }) },
  });

describe('the types of reportXStateStore', () => {
  it('takes a store made with createStore, and one an extension made', () => {
    const reportCart = () => reportXStateStore(createCart(), { identify: 'Cart' });

    expectTypeOf<ReturnType<typeof createCart>>().toExtend<XStateStore>();
    expectTypeOf(reportCart).returns.toEqualTypeOf<() => void>();
  });

  it('takes an atom, a computed atom, an asynchronous atom and what store.select() makes', () => {
    const reportAtoms = () => {
      const count = createAtom(0);
      reportXStateStore(count, { identify: 'Count', select: (value) => value + 1 });
      reportXStateStore(
        createAtom(() => count.get() * 2),
        { identify: 'Doubled' },
      );
      reportXStateStore(
        createAsyncAtom(async () => 'ready'),
        { identify: 'Greeting' },
      );
      reportXStateStore(
        createCart().select((context) => context.items.length),
        { identify: 'Items' },
      );
    };

    expectTypeOf<ReturnType<typeof createAtom<number>>>().toExtend<XStateAtom<number>>();
    expectTypeOf(reportAtoms).toBeFunction();
  });

  it("hands a store's `select` the snapshot as plain data", () => {
    expectTypeOf<ReportXStateStoreOptions['select']>().toEqualTypeOf<
      ((state: Readonly<Record<string, unknown>>) => unknown) | undefined
    >();
  });
});
