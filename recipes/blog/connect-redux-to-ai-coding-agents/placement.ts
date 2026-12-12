// placement.ts: where the reporter goes. A middleware of the app refuses a second cart item, and
// the reporter is put before it or after it.
import { configureStore, createSlice, type Middleware, type PayloadAction } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[] },
  reducers: {
    added(state, action: PayloadAction<string>) {
      state.items.push(action.payload);
    },
  },
});

export const { added } = cart.actions;

// A rule of the app, as a middleware: the second item is never passed on
const oneItemOnly: Middleware<object, { cart: { items: string[] } }> =
  (api) => (next) => (action) => {
    if (added.match(action) && api.getState().cart.items.length >= 1) return undefined;
    return next(action);
  };

function makeStore(identify: string, reporterGoes: 'before' | 'after') {
  const reporter = reduxReporter({ identify });
  return configureStore({
    reducer: { cart: cart.reducer },
    middleware: (getDefaultMiddleware) =>
      reporterGoes === 'before'
        ? getDefaultMiddleware().concat(reporter, oneItemOnly)
        : getDefaultMiddleware().concat(oneItemOnly, reporter),
  });
}

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

export const reporterFirst = makeStore('ReporterFirst', 'before');
export const reporterLast = makeStore('ReporterLast', 'after');
