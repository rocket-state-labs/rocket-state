// The part of the app that has not moved: a Redux Toolkit store with one slice and the reporter.
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const session = createSlice({
  name: 'session',
  initialState: { user: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<string>) {
      state.user = action.payload;
    },
  },
});

export const { signedIn } = session.actions;

export const store = configureStore({
  reducer: { session: session.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Account' }))
      : getDefaultMiddleware(),
});
