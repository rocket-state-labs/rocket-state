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
  type ReduxReporter,
  type ReduxReporterOptions,
  type ReduxStore,
  type ReportReduxStoreOptions,
} from '../src/adapters/redux';

/**
 * The types of Redux 5 and Redux Toolkit 2 take the adapter without a cast. (Redux 4's
 * `Middleware`, whose `next` takes actions only, was checked against the reporter's
 * type too: that is why the dispatch the reporter wraps is generic.)
 */

const counterReducer = (count = 0, action: UnknownAction) =>
  action.type === 'counter/increased' ? count + 1 : count;

const loadCount = createAsyncThunk('counter/load', async () => 3);

describe('the types of the Redux adapter', () => {
  it('is a Redux 5 `Middleware`, for any state, and `applyMiddleware` takes it', () => {
    expectTypeOf<ReduxReporter>().toExtend<Middleware>();
    expectTypeOf<ReduxReporter>().toExtend<Middleware<{}, { count: number }>>();

    const store = createStore(counterReducer, applyMiddleware(reduxReporter({ identify: 'Shop' })));
    const legacyStore = legacy_createStore(
      counterReducer,
      applyMiddleware(reduxReporter({ identify: 'Shop' })),
    );
    expectTypeOf(store.getState()).toEqualTypeOf<number>();
    expectTypeOf(legacyStore.getState()).toEqualTypeOf<number>();
  });

  it("is taken by Toolkit's `concat`, and leaves the store's dispatch of a thunk typed", () => {
    const store = configureStore({
      reducer: { count: counterReducer },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
    });

    expectTypeOf(store.getState()).toEqualTypeOf<{ count: number }>();
    expectTypeOf(store.dispatch(loadCount()).unwrap).returns.resolves.toEqualTypeOf<number>();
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
});
