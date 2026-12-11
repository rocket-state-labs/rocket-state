import { it } from 'vitest';
import { zustandReporter, type ZustandReporter } from '../src/adapters/zustand';
import { createMiddlewareStore, isZustandAtLeast } from './adapters.zustandStores';
import {
  describeStoreMadeInState,
  strictModeStops,
  type CounterStore,
} from './helpers/strictModeStores';

function createCounter(reporter: ZustandReporter): CounterStore {
  strictModeStops.push(reporter.stopReporting);
  const store = createMiddlewareStore<{ count: number }>(reporter(() => ({ count: 0 })));
  return { increase: () => store.setState((state) => ({ count: state.count + 1 })) };
}

// (Zustand hands a middleware the store from 0.2.1 on: before, the reporter reports nothing)
if (!isZustandAtLeast('0.2.1')) {
  it.skip('zustandReporter under StrictMode: this Zustand hands a middleware no store', () => {});
} else {
  describeStoreMadeInState(
    'Zustand',
    () => () => createCounter(zustandReporter({ identify: 'Counter' })),
  );

  describeStoreMadeInState('Zustand, one reporter for every store,', () => {
    const reporter = zustandReporter({ identify: 'Counter' });
    return () => createCounter(reporter);
  });
}
