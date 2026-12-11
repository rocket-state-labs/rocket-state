import * as React from 'react';
import type { ReportedHookOptions } from './hookOptions';
import { useSetterCalls, type Setter } from './setterCalls';
import { useCommittedReport } from './useCommittedReport';

/** React 19's `useOptimistic`, which the types of React 16.8 to 18 do not declare. */
type ReactUseOptimistic = (passthrough: unknown, reducer?: unknown) => [unknown, Setter];

/**
 * React 19's `useOptimistic`, which also reports the state it shows, and the actions the
 * setter was given, to the MCP session (`npx rocket-state mcp`) when it is given a label
 * as one more, last argument:
 *
 * ```tsx
 * const [shownTodos, addTodo] = useOptimistic(todos, appendTodo, { identify: 'Todos shown' });
 * const [shownName, setShownName] = useOptimistic(name, { identify: 'Name shown' });
 * ```
 *
 * Reported under the label as `{ state, isOptimistic }`: `state` is what the component
 * shows, and `isOptimistic` is `true` while that is not the value passed in (`Object.is`),
 * the confirmed one: an optimistic update the server has not confirmed is on screen.
 * Reported when the component mounts, then after every commit that changed either.
 *
 * With a reducer, the action of a report lists what the setter was given since the last
 * commit of the component: one action, or `{ batched: [first, second] }` (a `FormData`
 * written as its entries). Every commit forgets them, also one that changed nothing; an
 * update after which React leaves the state as it was, and commits nothing of the
 * component, is listed with its next commit. Without a reducer, the setter is given the next state or a function
 * that makes it, and no action is listed: the change shows the state. When the Action
 * that the update was made in finishes (or throws), React drops the optimistic state: the
 * commit that shows the value passed in again, with no setter call, has the origin
 * `settled`, and its `state` says whether the screen converged (the value passed in now
 * holds what was shown) or rolled back. A value passed in that changes while an update is
 * still pending (set after an `await` outside a transition) is reported with the update
 * on top of it, as React shows it, with no action.
 *
 * Every other commit that follows a call has as its origin the component that made the
 * call, as `useState` names it (in development, on React 19.1 and later: the component
 * that created the element whose handler called the setter, inside its transition before
 * any `await`; none after an `await`, in a timer, in a form action, or in an effect),
 * each component once when there were several.
 *
 * It returns React's optimistic state, and in place of React's setter a stable function
 * of the adapter's, which notes what it is given and calls React's. The reducer is handed
 * to React as it is: React calls it again for every update still pending at every render,
 * and the adapter never calls it.
 *
 * Inside a hidden `<Activity>` (React 19.2 and later), which cleans effects up, it reports
 * as if unmounted: the label ends while hidden and is live again when shown, with the
 * value shown then and no action.
 *
 * React 19 only: on React 16.8 to 18 the entry still loads, and calling this throws what
 * calling React's missing hook throws (a `TypeError`: it is not a function). Without the
 * label it is React's hook and reports nothing; give the label on every render of a
 * component or on none, and give each mounted component a label of its own
 * (`` `Comment ${id}` ``): two components mounted under one label are reported apart, the
 * first to mount under the label and the next as `Comment#2` (then `#3`, the lowest
 * number free), and the bare label is free again once the first unmounts.
 */
export function useOptimistic<State>(
  passthrough: State,
  options?: ReportedHookOptions,
): [State, (action: State | ((pendingState: State) => State)) => void];
export function useOptimistic<State, Action>(
  passthrough: State,
  reducer: (state: State, action: Action) => State,
  options?: ReportedHookOptions,
): [State, (action: Action) => void];
export function useOptimistic(
  passthrough: unknown,
  reducerOrOptions?: unknown,
  optionsAfterReducer?: ReportedHookOptions,
): [unknown, Setter] {
  // A reducer is a function and the options an object, so the one never passes for the other
  const hasReducer = typeof reducerOrOptions === 'function';
  const options = hasReducer
    ? optionsAfterReducer
    : (reducerOrOptions as ReportedHookOptions | undefined);
  // (Read as a property at the call, not imported by name: React 16.8 to 18 have no such export)
  const stateAndSetter = (React as unknown as { useOptimistic: ReactUseOptimistic }).useOptimistic(
    passthrough,
    hasReducer ? reducerOrOptions : undefined,
  );
  if (options === undefined) {
    return stateAndSetter;
  }
  const [state, setter] = stateAndSetter;
  const [setterThatNotes, [, describe, wasCalledSinceCommit, endCommit, nameCallers]] =
    useSetterCalls(setter);
  // Whether the last commit showed an optimistic state
  const wasOptimistic = React.useRef(false);
  const isOptimistic = !Object.is(state, passthrough);
  const reported = React.useMemo(() => ({ state, isOptimistic }), [state, isOptimistic]);
  useCommittedReport(
    'useOptimistic',
    options.identify,
    reported,
    // (Without a reducer, what the setter was given is the state itself, or a function)
    () => (hasReducer ? describe(false) : undefined),
    () =>
      wasOptimistic.current && !isOptimistic && !wasCalledSinceCommit()
        ? 'settled'
        : nameCallers(false),
  );
  // (After the report: every commit forgets the calls, also one that changed nothing)
  React.useEffect(() => {
    wasOptimistic.current = isOptimistic;
    endCommit(false);
  });
  return [state, setterThatNotes];
}
