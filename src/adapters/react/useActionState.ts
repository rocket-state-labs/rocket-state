import * as React from 'react';
import type { ReportedHookOptions } from './hookOptions';
import { useSetterCalls, type Setter as Dispatch } from './setterCalls';
import { useCommittedReport } from './useCommittedReport';

/** React 19's `useActionState`, which the types of React 16.8 to 18 do not declare. */
type ReactUseActionState = (
  action: unknown,
  initialState: unknown,
  permalink?: string,
) => [state: unknown, dispatch: Dispatch, isPending: boolean];

/**
 * React 19's `useActionState`, which also reports the state of a form or an action, and
 * the payloads that led to it, to the MCP session (`npx rocket-state mcp`) when it is
 * given a label as one more, last argument:
 *
 * ```tsx
 * const [message, signUp, isPending] = useActionState(signUpAction, '', { identify: 'Sign-up' });
 * return <form action={signUp}>...</form>;
 * ```
 *
 * With a `permalink`, the label comes after it, as the fourth argument (also after a
 * `permalink` of `undefined`).
 *
 * Reported under the label as `{ state, isPending }`: when the component mounts, then
 * after every commit that changed either. The action of a report is what the dispatch
 * function was called with: a commit that is pending lists the payloads dispatched since
 * the last commit (the request in flight); the commit that is no longer pending lists
 * every payload dispatched since the last commit that was not pending, which React has
 * then applied, in the order they were dispatched: one payload, or `{ batched: [first,
 * second] }` (the first hundred, and `actionsNotListed` counting the rest). Its origin
 * names the components that made the calls it lists, as `useState` names them (in
 * development, on React 19.1 and later: the component that created the element whose
 * handler called the dispatch function; none for a form's `action`, which React calls
 * itself, after an `await`, in a timer, or in an effect), each once. The `FormData`
 * a form hands over is written as its entries, `{ email: 'ada@example.com' }`, a name sent
 * more than once with the list of its values, a file as a tag of its `name`, `size` and
 * `type`, a field named like a secret (`password`) redacted, and React's own `$ACTION_`
 * fields left out. Arguments bound to the action function
 * (`signUpAction.bind(null, userId)`) reach it before the previous state, never through
 * the dispatch function: they are not shown. An async action's state is reported when
 * React commits it, not when its promise settles. An action that throws or rejects makes
 * React throw to the nearest error boundary, which unmounts the component, and the
 * payloads noted with it.
 *
 * It returns React's state and `isPending`, and in place of React's dispatch function a
 * stable function of the adapter's, which notes the payload and calls React's (React's
 * own fields copied onto it, so that a `<form action={...}>` a server renders still posts
 * to a Server Function before the JavaScript loads). The action function is handed to
 * React as it is and called only by React, once per dispatch, in StrictMode too.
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
export function useActionState<State>(
  action: (state: Awaited<State>) => State | Promise<State>,
  initialState: Awaited<State>,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: () => void, isPending: boolean];
export function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];
export function useActionState<State>(
  action: (state: Awaited<State>) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink: string | undefined,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: () => void, isPending: boolean];
export function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink: string | undefined,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];
export function useActionState(
  action: unknown,
  initialState: unknown,
  permalinkOrOptions?: string | ReportedHookOptions,
  optionsAfterPermalink?: ReportedHookOptions,
): [unknown, Dispatch, boolean] {
  // A permalink is a string (or `undefined`) and the options an object, so the one never
  // passes for the other
  const options =
    typeof permalinkOrOptions === 'object' ? permalinkOrOptions : optionsAfterPermalink;
  const permalink = typeof permalinkOrOptions === 'object' ? undefined : permalinkOrOptions;
  // (Read as a property at the call, not imported by name: React 16.8 to 18 have no such export)
  const stateDispatchAndPending = (
    React as unknown as { useActionState: ReactUseActionState }
  ).useActionState(action, initialState, permalink);
  if (options === undefined) {
    return stateDispatchAndPending;
  }
  const [state, dispatch, isPending] = stateDispatchAndPending;
  const [dispatchThatNotes, [, describe, , endCommit, nameCallers]] = useSetterCalls(dispatch);
  const reported = React.useMemo(() => ({ state, isPending }), [state, isPending]);
  useCommittedReport(
    'useActionState',
    options.identify,
    reported,
    () => describe(isPending),
    () => nameCallers(isPending),
  );
  // (After the report: a commit that is no longer pending has applied every payload)
  React.useEffect(() => endCommit(isPending));
  return [state, dispatchThatNotes, isPending];
}
