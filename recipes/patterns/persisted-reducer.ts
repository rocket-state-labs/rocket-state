/**
 * A reducer pod whose state survives a reload.
 *
 * The gap it fills: `pod()` has a `persist` option and `reducerPod()` has none. Redux
 * users reach for `redux-persist`; here it is a persisted pod that holds the stored
 * copy, a reducer pod that starts from it, and middleware that writes each new state
 * back.
 *
 * Storage that answers later (React Native's AsyncStorage) is handled too: the stored
 * state is applied when it arrives, through an action the wrapper adds for itself.
 */
import { liftoff, pod, type PersistOption } from 'rocket-state';
import {
  reducerPod,
  type Reducer,
  type ReducerMiddleware,
  type ReducerPod,
} from 'rocket-state/reducer';

const LOADED = '@@persisted/loaded';
interface LoadedAction<State> {
  type: typeof LOADED;
  state: State;
}

export interface PersistedReducerOptions<State, Action> {
  persist: PersistOption;
  identify?: string;
  middleware?: ReadonlyArray<ReducerMiddleware<State, Action>>;
}

// #region snippet
export function persistedReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options: PersistedReducerOptions<State, Action>,
): ReducerPod<State, Action> {
  // The stored copy. Not app state of its own, so `restorePods()` leaves it alone.
  const stored$ = pod(initialState, { persist: options.persist, restorable: false });
  const isLoaded = (action: Action | LoadedAction<State>): action is LoadedAction<State> =>
    (action as { type?: unknown }).type === LOADED;

  const state$ = reducerPod<State, Action | LoadedAction<State>>(
    (state, action) => (isLoaded(action) ? action.state : reducer(state, action)),
    // `localStorage` has answered by now; storage that answers later is applied below
    stored$.peek(),
    {
      identify: options.identify,
      middleware: [
        (action, previousState, nextState) => {
          stored$.set(nextState);
          if (!isLoaded(action)) {
            options.middleware?.forEach((run) => run(action, previousState, nextState));
          }
        },
      ],
    },
  );

  if (!stored$.isHydrated.peek()) {
    void liftoff(stored$.isHydrated).then(() => {
      const loaded: LoadedAction<State> = { type: LOADED, state: stored$.peek() };
      // (`dispatch` checks an action against a union it knows; here part of the union is generic)
      (state$.dispatch as (createAction: () => LoadedAction<State>) => void)(() => loaded);
    });
  }
  return state$ as unknown as ReducerPod<State, Action>;
}
// #endregion snippet
