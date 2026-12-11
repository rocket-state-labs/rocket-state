import { describe, it, expectTypeOf } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { trackHistory as trackHistoryV2 } from '@legendapp/state/history';
import { persistObservable } from '@legendapp/state/persist';
import { trackHistory as trackHistoryV3 } from '@legendapp/state-v3/helpers/trackHistory';
import { undoRedo } from '@legendapp/state-v3/helpers/undoRedo';
import {
  reportLegendObservable,
  type ReportLegendObservableOptions,
} from '../src/adapters/legend-state';

/**
 * The adapter declares the part of an observable it uses instead of importing
 * Legend-State's types, so the real observables of both versions must fit that
 * declaration as they are, without a cast. (`pnpm typecheck` checks these; at run time
 * they assert nothing.)
 */

/** `true` when `reportLegendObservable` takes a value of this type as its first argument. */
type IsAccepted<Value> = Value extends Parameters<typeof reportLegendObservable>[0] ? true : false;

interface Shop {
  cart: { items: Array<{ id: number; qty: number }>; total: number };
  tags: Set<string>;
  prices: Map<string, number>;
}

function createShop(): Shop {
  return { cart: { items: [], total: 0 }, tags: new Set(), prices: new Map() };
}

describe('the observable types reportLegendObservable takes', () => {
  it('accepts every kind of Legend-State 2 observable', () => {
    const shop$ = legendStateV2.observable(createShop());
    const count$ = legendStateV2.observable(0);
    const list$ = legendStateV2.observable([1, 2]);
    const total$ = legendStateV2.computed(() => shop$.cart.total.get() * 2);

    expectTypeOf<IsAccepted<typeof shop$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart.items>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart.total>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.tags>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.prices>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof count$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof list$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof total$>>().toEqualTypeOf<true>();
  });

  it('accepts every kind of Legend-State 3 observable', () => {
    const shop$ = legendStateV3.observable(createShop());
    const count$ = legendStateV3.observable(0);
    const list$ = legendStateV3.observable([1, 2]);
    const total$ = legendStateV3.computed(() => shop$.cart.total.get() * 2);
    const withComputedChild$ = legendStateV3.observable({ price: 2, double: (): number => 4 });

    expectTypeOf<IsAccepted<typeof shop$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart.items>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.cart.total>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.tags>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof shop$.prices>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof count$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof list$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof total$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof withComputedChild$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof withComputedChild$.double>>().toEqualTypeOf<true>();
  });

  it('accepts the sync states and the history observables of both versions', () => {
    // (Each fits as an observable, and as the option `syncState`)
    const todosV2$ = legendStateV2.observable({ items: [] as string[] });
    // (Its type only: persisting needs a plugin, and this file asserts nothing at run time)
    type PersistedV2 = ReturnType<typeof persistObservable<{ items: string[] }>>;
    const todosV3$ = legendStateV3.observable({ items: [] as string[] });
    const syncStateV3$ = legendStateV3.syncState(todosV3$);
    const historyV2$ = trackHistoryV2(todosV2$);
    const historyV3$ = trackHistoryV3(todosV3$);
    const { undos$, redos$ } = undoRedo(todosV3$);

    expectTypeOf<IsAccepted<PersistedV2['state']>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof syncStateV3$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof historyV2$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof historyV3$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof undos$>>().toEqualTypeOf<true>();
    expectTypeOf<IsAccepted<typeof redos$>>().toEqualTypeOf<true>();
  });

  it('refuses what is not an observable', () => {
    // (A store of another library, by its shape: this file runs on every Legend-State
    // release, and must not depend on which Zustand is installed)
    const zustandStore = { getState: () => ({ count: 0 }), subscribe: () => () => {} };
    const onlyPeek = { peek: () => 1 };

    expectTypeOf<IsAccepted<typeof zustandStore>>().toEqualTypeOf<false>();
    expectTypeOf<IsAccepted<typeof onlyPeek>>().toEqualTypeOf<false>();
    expectTypeOf<IsAccepted<Shop>>().toEqualTypeOf<false>();
  });

  it('takes the label as `identify`', () => {
    expectTypeOf<ReportLegendObservableOptions['identify']>().toEqualTypeOf<string>();
  });

  it('takes Legend-State 2’s `internal.globalState` as `loadingState`', () => {
    expectTypeOf(legendStateV2.internal.globalState).toMatchTypeOf<
      NonNullable<ReportLegendObservableOptions['loadingState']>
    >();
  });
});
