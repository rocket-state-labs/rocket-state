// account.ts: a store that holds a sign-in, to show what is kept in the app and what is not. Its
// values are synthetic. A refresh's payload is the token itself: a bare string has no key for the
// guard to read.
import { configureStore, createSlice, type Middleware, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const session = createSlice({
  name: 'session',
  initialState: { user: null as string | null, accessToken: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<{ user: string; accessToken: string }>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
    },
    tokenRefreshed(state, action: PayloadAction<string>) {
      state.accessToken = action.payload;
    },
  },
});

export const { signedIn, tokenRefreshed } = session.actions;

/** The store, reported by the reporter it is given. */
export function makeAccountStore(reporter: Middleware) {
  return configureStore({
    reducer: { session: session.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
}

/** The reporter as written. */
export const plainReporter = () => reduxReporter({ identify: 'Account' });

/** The reporter with the refresh's payload left out of the report. */
export const sanitizedReporter = () =>
  // #region sanitizer
  reduxReporter({
    identify: 'Account',
    actionSanitizer: (action) =>
      action.type === tokenRefreshed.type ? { type: action.type } : action,
  });
// #endregion sanitizer
