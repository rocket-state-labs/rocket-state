import { describe, it, expectTypeOf } from 'vitest';
import {
  applyMiddleware,
  createStore,
  legacy_createStore,
  type Middleware,
  type Store,
  type UnknownAction,
} from 'redux';
import { configureStore, createAsyncThunk, type EnhancedStore } from '@reduxjs/toolkit';
import {
  reduxReporter,
  reportReduxStore,
  type ReduxAction,
  type ReduxReporter,
  type ReduxReporterOptions,
  type ReduxStore,
  type ReportReduxStoreOptions,
} from '../src/adapters/redux';

/**
 * The types of Redux 5 and Redux Toolkit 2 take the adapter without a cast. (Redux 4's
 * `Middleware`, whose `next` takes actions only, was checked against the reporter's
 * type too: that is why the dispatch the reporter wraps is generic.)
 *
 * Nothing of Redux or Toolkit is called here, only typed: the stores are made in
 * functions that never run, so this file passes, and checks nothing, at run time on a
 * version of either that has none of them (`legacy_createStore` is Redux 4.2's).
 */

const counterReducer = (count = 0, action: UnknownAction) =>
  action.type === 'counter/increased' ? count + 1 : count;

const createLoadCount = () => createAsyncThunk('counter/load', async () => 3);

describe('the types of the Redux adapter', () => {
  it('is a Redux 5 `Middleware`, for any state, and `applyMiddleware` takes it', () => {
    expectTypeOf<ReduxReporter>().toExtend<Middleware>();
    expectTypeOf<ReduxReporter>().toExtend<Middleware<{}, { count: number }>>();

    const createReportedStore = () =>
      createStore(counterReducer, applyMiddleware(reduxReporter({ identify: 'Shop' })));
    const createLegacyStore = () =>
      legacy_createStore(counterReducer, applyMiddleware(reduxReporter({ identify: 'Shop' })));
    expectTypeOf(createReportedStore)
      .returns.toHaveProperty('getState')
      .returns.toEqualTypeOf<number>();
    expectTypeOf(createLegacyStore)
      .returns.toHaveProperty('getState')
      .returns.toEqualTypeOf<number>();
  });

  it("is taken by Toolkit's `concat`, and leaves the store's dispatch of a thunk typed", () => {
    const createToolkitStore = () =>
      configureStore({
        reducer: { count: counterReducer },
        middleware: (getDefaultMiddleware) =>
          getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
      });
    type ToolkitStore = ReturnType<typeof createToolkitStore>;
    const dispatchLoad = (store: ToolkitStore) => store.dispatch(createLoadCount()());

    expectTypeOf<ReturnType<ToolkitStore['getState']>>().toEqualTypeOf<{ count: number }>();
    expectTypeOf(dispatchLoad)
      .returns.toHaveProperty('unwrap')
      .returns.resolves.toEqualTypeOf<number>();
  });

  it('takes a Redux store and a Toolkit store as they are typed, and returns the function that ends it', () => {
    expectTypeOf<Store<number>>().toExtend<ReduxStore>();
    expectTypeOf<EnhancedStore<{ count: number }>>().toExtend<ReduxStore>();
    expectTypeOf(reportReduxStore).returns.toEqualTypeOf<() => void>();
  });

  it('refuses what is not a store, and options without a label', () => {
    expectTypeOf<{ getState(): number }>().not.toExtend<ReduxStore>();
    expectTypeOf<{}>().not.toExtend<ReportReduxStoreOptions>();
    expectTypeOf<{ identify: number }>().not.toExtend<ReduxReporterOptions>();
  });

  it("takes `predicate` typed with Redux's own action, and infers the state from the options", () => {
    interface ShopState {
      count: number;
    }
    const selectCount = (state: ShopState) => state.count;
    const reporter = reduxReporter({
      identify: 'Shop',
      predicate: (_state, action: UnknownAction) => !action.type.startsWith('api/'),
      stateSanitizer: (state) => state.count,
      selectors: { count: selectCount },
    });

    expectTypeOf(reporter).toEqualTypeOf<ReduxReporter>();
    expectTypeOf<ReduxReporterOptions<ShopState>['stateSanitizer']>()
      .parameter(0)
      .toEqualTypeOf<ShopState>();
    expectTypeOf<UnknownAction>().toExtend<ReduxAction>();
    expectTypeOf<{
      identify: 'Shop';
      actionsDenylist: readonly ['api/', 'persist/'];
      actionsAllowlist: 'cart/';
      actionSanitizer: (action: UnknownAction) => { type: string };
    }>().toExtend<ReduxReporterOptions>();
    expectTypeOf<{
      identify: 'Shop';
      actionsDenylist: RegExp;
    }>().not.toExtend<ReduxReporterOptions>();
  });

  it("infers the state of `reportReduxStore`'s options from the store", () => {
    const report = (store: Store<{ count: number }>) =>
      reportReduxStore(store, {
        identify: 'Shop',
        stateSanitizer: (state) => state.count,
        selectors: { doubled: (state) => state.count * 2 },
      });

    expectTypeOf(report).returns.toEqualTypeOf<() => void>();
    expectTypeOf<ReportReduxStoreOptions<number>>().not.toHaveProperty('predicate');
  });
});
