import { emitInstrumentationEvent, labelFromHook } from '../instrumentation';
import { PodNode, type PodNodeOptions } from '../node';
import { getReadonlyHandle } from '../proxy';
import { launchPods } from '../tracking';
import type {
  ActionCreator,
  ActionTypes,
  InstrumentationSource,
  NotInferred,
  Origin,
  Reducer,
  ReducerPod,
  ReducerPodOptions,
  StrictReducerPod,
  WhenFieldNamed,
} from '../types';
import type { StateObjects } from './stateObjects';
import { reuseUnchangedParts } from './structuralDiff';

/**
 * What every dispatch callback receives as `type`. Reading any property gives the
 * property's own name, so `type.SET` is `'SET'`; TypeScript limits the names to
 * the action types of the pod it is used with. One object serves every reducer pod.
 */
const ACTION_TYPES: unknown = /* @__PURE__ */ new Proxy(
  {},
  { get: (_actionTypes, typeName) => typeName },
);

/**
 * Builds a reducer pod. `readReducer` is asked for the reducer on every dispatch,
 * so a hook can hand over the function of its latest render. `hookName` is given
 * by `useReducerPod()`: the pod is then component-scoped (never reset by a
 * bare `restorePods()`) and named after the hook in DevTools.
 */
export function createReducerPod<State, Action>(
  readReducer: () => Reducer<State, Action>,
  initialState: State,
  options: ReducerPodOptions<State, Action> | undefined,
  hookName?: InstrumentationSource,
): ReducerPod<State, Action> {
  const isOwnedByComponent = hookName !== undefined;
  const middleware = options?.middleware ?? [];
  const identify = options?.devtools === false ? undefined : options?.identify;
  const devtoolsLabel = isOwnedByComponent ? labelFromHook(hookName, identify) : identify;
  const stateOptions: PodNodeOptions<State> = {
    restorable: !isOwnedByComponent,
    // No `identify`: the reducer pod reports once per dispatch, with the action
    ownerLabel: devtoolsLabel,
  };
  // Built directly rather than through `pod()`, so a state that is a function is
  // stored as a value instead of becoming a computed pod
  const stateNode = new PodNode<State>(initialState, undefined, '', stateOptions);
  /** `true` while the reducer runs: what it returns is diffed against the state it was given. */
  let isReducing = false;
  /** Every object the state holds or has held (see `reuseUnchangedParts`). */
  const stateObjects: StateObjects = new WeakSet();

  function dispatch(createAction: ActionCreator<Action>, writeOrigin?: Origin): void {
    if (typeof createAction !== 'function') {
      // The object form `dispatch({ type })` no longer exists; say what to write instead
      throw new Error(
        'Rocket State: dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))',
      );
    }
    if (isReducing) {
      // The state the outer reducer returns would be laid over what this dispatch
      // wrote, and neither reducer's result would be the state
      throw new Error('Rocket State: a reducer may not dispatch');
    }
    launchPods(() => {
      // Inside the launch, under its origin: a pod the callback writes reaches its
      // readers together with the state the action makes
      const action = createAction(ACTION_TYPES as ActionTypes<Action>);
      const previousState = stateNode.peek();
      let reducedState: State;
      isReducing = true;
      try {
        reducedState = readReducer()(previousState, action);
      } finally {
        isReducing = false;
      }
      // One write: every pod whose part of the state is another object than before is
      // told, and no other. (`hydrate` stores a function as it is, and does nothing
      // when the reducer changed nothing.)
      /** What middleware is handed as `nextState` (see `handOnToMiddleware`). */
      let middlewareState: unknown;
      stateNode.hydrate(
        reuseUnchangedParts(
          previousState,
          reducedState,
          stateObjects,
          // (Worked out only for a pod that has middleware)
          middleware.length > 0 ? (handedOn) => (middlewareState = handedOn) : undefined,
        ) as State,
      );
      // DevTools is told what was stored: nothing a middleware does to what it is
      // handed reaches it
      const nextState = stateNode.peek();
      // Reported before the middleware runs: one that dispatches, or throws, must not
      // put this dispatch after its own in DevTools, or keep it out
      if (devtoolsLabel !== undefined) {
        emitInstrumentationEvent('reducerPod', devtoolsLabel, undefined, nextState, action);
      }
      const errors: unknown[] = [];
      for (const observeDispatch of middleware) {
        try {
          // (Typed `void`, so whatever a middleware returns compiles)
          const returned: unknown = observeDispatch(
            action,
            previousState,
            middlewareState as State,
          );
          if (typeof returned === 'function') {
            // `(store) => (next) => (action) => ...` is Redux's shape, and does nothing here
            throw new Error(
              'Rocket State: middleware is called with (action, previousState, nextState)',
            );
          }
        } catch (error) {
          // Every middleware is still called: one that fails must not silence the rest
          errors.push(error);
        }
      }
      if (errors.length > 0) {
        throw errors[0];
      }
    }, writeOrigin);
  }

  // The read-only Proxy as prototype answers `get`, `peek`, `onChange`, child
  // pods, ... while `dispatch` is the only own property. Plain assignment would
  // reach the Proxy's `set` trap (which throws), so the property is defined here.
  return Object.create(getReadonlyHandle(stateNode as PodNode<unknown>), {
    dispatch: { value: dispatch, enumerable: true },
  }) as ReducerPod<State, Action>;
}

/**
 * Creates a Redux-style pod: state changes only through `dispatch()`, which takes
 * a function that builds the action: `dispatch((type) => ({ type: type.SET, value: 1 }))`.
 *
 * Each dispatch runs the reducer, diffs its result against the current state so
 * only the leaf pods that changed notify their readers, then calls every
 * middleware with `(action, previousState, nextState)`. The whole dispatch is one
 * launch, so a satellite reading several changed leaves runs once.
 */
// Before the others: a state with a field called `dispatch` takes this one, in which the
// field has no child pod and `dispatch` is the method, as when the code runs. Any other
// state, and a generic one, fails it (`WhenFieldNamed`) and takes the next.
export function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State & WhenFieldNamed<State, 'dispatch'>,
  options?: ReducerPodOptions<State, Action>,
): StrictReducerPod<State, Action>;
export function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
// Tried when the first does not fit: a reducer that says what its state is decides
// it. `{ theme: 'light' }` is then read as that state, where the signature above
// takes it for an object whose `theme` is any string, which the reducer refuses.
export function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: NotInferred<State>,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
export function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action> {
  return createReducerPod(() => reducer, initialState, options);
}
