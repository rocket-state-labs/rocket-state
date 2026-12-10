import { createReducerPod } from '../reducer/reducerPod';
import type {
  NotInferred,
  Reducer,
  ReducerPod,
  ReducerPodOptions,
  StrictReducerPod,
  WhenFieldNamed,
} from '../types';
import { useCommittedRef, useCreatedOnce } from './syncExternalStore';

/**
 * Creates a reducer pod that belongs to one component instance. It takes the same
 * arguments as `reducerPod()`, is created once on the first render, and is never
 * reset by a bare `restorePods()`.
 *
 * Every dispatch runs the reducer of the latest render React committed, so the
 * reducer may read props, and reads the ones that are on screen. The initial state
 * and the options are read once.
 */
// Before the others: a state with a field called `dispatch` takes this one, in which the
// field has no child pod and `dispatch` is the method, as when the code runs. Any other
// state, and a generic one, fails it (`WhenFieldNamed`) and takes the next.
export function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State & WhenFieldNamed<State, 'dispatch'>,
  options?: ReducerPodOptions<State, Action>,
): StrictReducerPod<State, Action>;
export function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
// (A reducer that says what its state is decides it, as for `reducerPod()`)
export function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: NotInferred<State>,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
export function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action> {
  const reducerRef = useCommittedRef(reducer);

  return useCreatedOnce(() =>
    createReducerPod(() => reducerRef.current, initialState, options, 'useReducerPod'),
  );
}
