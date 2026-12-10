/**
 * Middleware that can change, delay or stop an action.
 *
 * The gap it fills: `reducerPod()` middleware runs after the state is applied and only
 * observes. Redux middleware sits in front of the reducer: it can transform an
 * action, hold it back, turn one into several, or run a function in its place
 * (thunks), and a whole ecosystem is built on that.
 *
 * `interceptDispatch(pod$, ...interceptors)` returns a `dispatch` with that chain in
 * front of the pod. Each interceptor gets the action, `next` to pass it on (or not),
 * and `api` with `getState` and `dispatch`, as Redux middleware does.
 */
import type { ReducerPod } from 'rocket-state/reducer';

export interface InterceptorApi<State, Action> {
  getState(): State;
  /** Sends an action through the whole chain again. */
  dispatch(action: Action): void;
}

export type Interceptor<State, Action> = (
  action: Action,
  next: (action: Action) => void,
  api: InterceptorApi<State, Action>,
) => void;

// #region snippet
export function interceptDispatch<State, Action>(
  pod$: ReducerPod<State, Action>,
  ...interceptors: Array<Interceptor<State, Action>>
): (action: Action) => void {
  const reduce = (action: Action): void => pod$.dispatch(() => action);
  const api: InterceptorApi<State, Action> = {
    getState: () => pod$.peek() as State,
    dispatch: (action) => dispatch(action),
  };
  // The last interceptor's `next` is the reducer; each earlier one's is the one after it
  const dispatch = interceptors.reduceRight<(action: Action) => void>(
    (next, interceptor) => (action) => interceptor(action, next, api),
    reduce,
  );
  return dispatch;
}

/** Redux Thunk in four lines: a function dispatched as an action is called with the api. */
export type Thunk<State, Action> = (
  api: InterceptorApi<State, Action | Thunk<State, Action>>,
) => void;
export function thunks<State, Action>(): Interceptor<State, Action | Thunk<State, Action>> {
  return (action, next, api) =>
    typeof action === 'function' ? (action as Thunk<State, Action>)(api) : next(action);
}
// #endregion snippet
