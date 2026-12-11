import { describe, it, expectTypeOf } from 'vitest';
import type { create as zustandCreate } from 'zustand';
import type { createStore as zustandCreateStore } from 'zustand/vanilla';
import type {
  combine as zustandCombine,
  devtools as zustandDevtools,
  persist as zustandPersist,
  redux as zustandRedux,
  subscribeWithSelector as zustandSubscribeWithSelector,
} from 'zustand/middleware';
import type { immer as zustandImmer } from 'zustand/middleware/immer';
import {
  zustandReporter,
  reportZustandStore,
  type ZustandReporter,
  type ZustandReporterOptions,
  type ZustandStore,
} from '../src/adapters/zustand';

/**
 * The types of Zustand 5 take the reporter in every position, without a cast, and keep
 * what each middleware adds to the store. (The same positions were checked against the
 * types of Zustand 3.7 and 4.5: that is why the reporter's first signature takes its type
 * from where it is used.)
 *
 * Nothing of Zustand is called here, only typed: its functions are declared, and the
 * stores are made in functions that never run, so this file loads on every release.
 */

declare const create: typeof zustandCreate;
declare const createStore: typeof zustandCreateStore;
declare const devtools: typeof zustandDevtools;
declare const persist: typeof zustandPersist;
declare const immer: typeof zustandImmer;
declare const subscribeWithSelector: typeof zustandSubscribeWithSelector;
declare const redux: typeof zustandRedux;
declare const combine: typeof zustandCombine;

interface Cart {
  items: string[];
  add: (item: string) => void;
}

const reportCart = () => zustandReporter({ identify: 'Cart' });

describe('the types of zustandReporter', () => {
  it('takes the function that makes the state inside `devtools` and `persist`, keeping the name of a write', () => {
    const createCart = () =>
      create<Cart>()(
        devtools(
          persist(
            reportCart()((set) => ({
              items: [],
              add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
            })),
            { name: 'cart' },
          ),
        ),
      );
    // (Compiles only if the store's `setState` still takes the name `devtools` adds)
    const emptyCart = (cart: ReturnType<typeof createCart>) =>
      cart.setState({ items: [] }, false, { type: 'cart/emptied' });
    const hasHydrated = (cart: ReturnType<typeof createCart>) => cart.persist.hasHydrated();

    expectTypeOf(createCart).returns.toHaveProperty('getState').returns.toEqualTypeOf<Cart>();
    expectTypeOf(emptyCart).toBeFunction();
    expectTypeOf(hasHydrated).returns.toEqualTypeOf<boolean>();
  });

  it('takes a function inside `immer` and `subscribeWithSelector`, which write to a draft', () => {
    const createCart = () =>
      createStore<Cart>()(
        devtools(
          subscribeWithSelector(
            immer(
              reportCart()((set) => ({
                items: [],
                add: (item) => set((cart) => void cart.items.push(item), false, 'cart/add'),
              })),
            ),
          ),
        ),
      );
    const watchSize = (cart: ReturnType<typeof createCart>) =>
      cart.subscribe(
        (state) => state.items.length,
        (size) => size,
      );

    expectTypeOf(watchSize).returns.toEqualTypeOf<() => void>();
  });

  it('goes outside every middleware too, and the store keeps their types', () => {
    const createCart = () =>
      create<Cart>()(
        reportCart()(
          devtools(
            persist(
              (set) => ({ items: [], add: (item) => set({ items: [item] }, false, 'cart/add') }),
              { name: 'cart' },
            ),
          ),
        ),
      );
    const hasHydrated = (cart: ReturnType<typeof createCart>) => cart.persist.hasHydrated();

    expectTypeOf(hasHydrated).returns.toEqualTypeOf<boolean>();
  });

  it('takes `redux` and `combine`, whose types are inferred, with no type given', () => {
    type CounterAction = { type: 'inc' } | { type: 'dec' };
    const countReducer = (state: { count: number }, action: CounterAction) => ({
      count: state.count + (action.type === 'inc' ? 1 : -1),
    });
    const createCounter = () =>
      create(devtools(zustandReporter({ identify: 'Counter' })(redux(countReducer, { count: 0 }))));
    const increase = (counter: ReturnType<typeof createCounter>) =>
      counter.dispatch({ type: 'inc' });
    const createCombined = () =>
      create(
        zustandReporter({ identify: 'Counter' })(
          combine({ count: 0 }, (set) => ({
            inc: () => set((state) => ({ count: state.count + 1 })),
          })),
        ),
      );

    expectTypeOf(increase).returns.toEqualTypeOf<CounterAction>();
    expectTypeOf(createCombined)
      .returns.toHaveProperty('getState')
      .returns.toEqualTypeOf<{ count: number } & { inc: () => void }>();
  });

  it('returns the store function with its type, and has `stopReporting`', () => {
    const createState = (set: (partial: Partial<Cart>) => void): Cart => ({
      items: [],
      add: (item) => set({ items: [item] }),
    });

    expectTypeOf(reportCart()(createState)).toEqualTypeOf(createState);
    expectTypeOf<ZustandReporter['stopReporting']>().toEqualTypeOf<() => void>();
  });

  it('refuses options without a label', () => {
    expectTypeOf<{}>().not.toExtend<ZustandReporterOptions>();
    expectTypeOf<{ identify: number }>().not.toExtend<ZustandReporterOptions>();
  });
});

describe('the types of reportZustandStore', () => {
  it('takes a store made with any middleware as it is typed', () => {
    const createCart = () =>
      create<Cart>()(
        devtools(persist((): Cart => ({ items: [], add: () => {} }), { name: 'cart' })),
      );

    expectTypeOf<ReturnType<typeof createCart>>().toExtend<ZustandStore>();
    expectTypeOf(reportZustandStore).returns.toEqualTypeOf<() => void>();
  });
});
