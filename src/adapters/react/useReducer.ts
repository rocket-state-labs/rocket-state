import * as React from 'react';
import type { ReducerActionArguments, ReportedHookOptions } from './hookOptions';
import { noteStepsOf, takeActionsBetween, type ReducerStep } from './reducerSteps';
import { useCommittedReport } from './useCommittedReport';

type Reducer<State> = (previousState: State, action: unknown) => State;

/** React's `useReducer`, as `useReactReducer` calls it. */
type ReactUseReducer = <State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  init?: (initialArgument: unknown) => State,
) => [State, (action: unknown) => void];

/**
 * React's `useReducer`, which also reports the state it holds, and the action that
 * changed it, to the MCP session (`npx rocket-state mcp`) when it is given a label:
 * `const [form, dispatch] = useReducer(formReducer, initialForm, { identify: 'Checkout form' })`.
 * With an `init` function the label comes after it, as the fourth argument.
 *
 * It returns what React's hook returns: the state, and the same stable `dispatch`. The
 * state is reported when the component mounts, then once for every commit that changed
 * it, with the action as a Redux event carries it. When several dispatches are applied
 * in one render (three clicks' worth batched by React), the commit is one report whose
 * action is `{ batched: [first, second, third] }`, in the order React applied them; an
 * action that changed nothing is left out of that list. The reducer is called exactly
 * as often as React calls it, never more. Without the label it is React's hook and
 * reports nothing; give the label on every render of a component or on none.
 */
export function useReducer<State, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialState: State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
export function useReducer<State, Initial, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialArgument: Initial,
  init: (initialArgument: Initial) => State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
export function useReducer<State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  initOrOptions?: ((initialArgument: unknown) => State) | ReportedHookOptions,
  optionsAfterInit?: ReportedHookOptions,
): [State, (action: unknown) => void] {
  // `init` is a function and the options an object, so the one never passes for the other
  const init = typeof initOrOptions === 'function' ? initOrOptions : undefined;
  const options = typeof initOrOptions === 'function' ? optionsAfterInit : initOrOptions;
  if (options === undefined) {
    return useReactReducer(reducer, initialArgument, init);
  }
  const stepsHolder = React.useRef<ReducerStep[] | undefined>(undefined);
  if (stepsHolder.current === undefined) {
    stepsHolder.current = [];
  }
  const steps = stepsHolder.current;
  // A new function only for a new reducer: React 16 and 17 call the reducer again for an
  // update they computed as it was dispatched when the reducer they are given has changed
  const reducerThatNotesSteps = React.useMemo(() => noteStepsOf(reducer, steps), [reducer, steps]);
  const stateAndDispatch = useReactReducer(reducerThatNotesSteps, initialArgument, init);
  useCommittedReport(
    'useReducer',
    options.identify,
    stateAndDispatch[0],
    (reportedState, committedState) => takeActionsBetween(steps, reportedState, committedState),
  );
  return stateAndDispatch;
}

/** React's `useReducer`, with one signature for `init` given or not (React's types have two). */
function useReactReducer<State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  init: ((initialArgument: unknown) => State) | undefined,
): [State, (action: unknown) => void] {
  return (React.useReducer as ReactUseReducer)(reducer, initialArgument, init);
}
