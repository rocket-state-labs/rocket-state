import { createSlice } from '@reduxjs/toolkit';
import { reduxReporter, type ReduxReporter } from '../src/adapters/redux';
import { configureStoreOnAnyToolkit } from './adapters.reduxToolkitVersion';
import {
  describeStoreMadeInState,
  strictModeStops,
  type CounterStore,
} from './helpers/strictModeStores';

const counterSlice = createSlice({
  name: 'counter',
  initialState: 0,
  reducers: { increased: (count) => count + 1 },
});

/** A store made as Toolkit's documentation makes one, with the reporter last. */
function createCounter(reporter: ReduxReporter): CounterStore {
  strictModeStops.push(reporter.stopReporting);
  const store = configureStoreOnAnyToolkit({
    reducer: counterSlice.reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
  return { increase: () => store.dispatch(counterSlice.actions.increased()) };
}

describeStoreMadeInState(
  'Redux Toolkit',
  () => () => createCounter(reduxReporter({ identify: 'Counter' })),
);

describeStoreMadeInState('Redux Toolkit, one reporter for every store,', () => {
  const reporter = reduxReporter({ identify: 'Counter' });
  return () => createCounter(reporter);
});
