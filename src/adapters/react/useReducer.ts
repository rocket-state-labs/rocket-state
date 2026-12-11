import * as React from 'react';
import type { ReducerActionArguments, ReportedHookOptions } from './hookOptions';
import { createHookSteps, type ReducerHookSteps } from './reducerSteps';
import { useSetterCalls } from './setterCalls';
import { useCommittedReport } from './useCommittedReport';

type Reducer<State> = (previousState: State, action: unknown) => State;

/** React's `useReducer`, as `useReactReducer` calls it. */
type ReactUseReducer = <State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  init?: (initialArgument: unknown) => State,
) => [State, (action: unknown) => void];

/**
 * React's `useReducer`, which also reports the state it holds, and the actions that
 * changed it, to the MCP session (`npx rocket-state mcp`) when it is given a label:
 * `const [form, dispatch] = useReducer(formReducer, initialForm, { identify: 'Checkout form' })`.
 * With an `init` function the label comes after it, as the fourth argument, and so it may
 * after an `init` of `undefined`.
 *
 * It returns React's state and, in place of React's `dispatch`, a stable function of the
 * adapter's (the same for the life of the component, as React's is), which calls React's
 * once, at once. The state is reported when the component mounts, then once for every
 * commit that changed it, with the actions React applied in the render it committed, as a
 * Redux event carries an action: the one action, or `{ batched: [first, second, third] }` in the
 * order React applied them when it applied several (three clicks' worth batched into one
 * render). A hundred are listed at most: `{ batched, actionsNotListed: 50 }` counts those
 * after them. An action that changed nothing is left out, as is one that changed the
 * state in place and returned the same object, which React sees as no change either. A
 * dispatch made during render is listed with the commit of that render (when the actions
 * before it in the render changed nothing together, they are left out).
 *
 * React may hold an update back (a transition) and commit later ones first. The render
 * that applies it at last applies the later ones again after it, from the state before
 * it, and its commit lists all it applied: `startTransition(() => dispatch(view))` then
 * `dispatch(like)` on a counter reports 1 with `like`, then 2 with `{ batched: [view, like] }`.
 * An action is listed with every commit that applied it.
 *
 * The report has an origin where React can say who dispatched: the component that created
 * the element whose handler made the call, as React's owner stack names it; in
 * development, on React 19.1 and later, while a session is on. None after an `await`, in
 * a timer, in a form action, during a render, or in an effect (where the owner stack names
 * the component that rendered the effect's component). When dispatches from several
 * components land in one commit it names each once, in the order of their first call
 * (`AddButton, Sidebar`). The dispatches named are those since the component's last
 * commit, which are not always the actions it lists: a dispatch a transition holds back
 * is named by the first commit after it, which does not apply it, and not by the later
 * commit that does. A dispatch after which React leaves the state as it was, and commits
 * nothing of the component, is named with its next commit.
 *
 * The reducer is called exactly as often as React calls it, never more. Without the
 * label it is React's hook, returns React's very `dispatch` and reports nothing; give the
 * label on every render of a component or on none.
 *
 * Inside a hidden `<Activity>` (React 19.2 and later), which cleans effects up, it reports
 * as if unmounted: the label ends while hidden and is live again when shown, with the
 * value shown then and no action.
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
export function useReducer<State, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialState: State,
  init: undefined,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
export function useReducer<State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  initOrOptions?: ((initialArgument: unknown) => State) | ReportedHookOptions,
  optionsAfterInit?: ReportedHookOptions,
): [State, (action: unknown) => void] {
  // `init` is a function (or `undefined`, before options) and the options an object, so
  // the one never passes for the other
  const init = typeof initOrOptions === 'function' ? initOrOptions : undefined;
  const options = typeof initOrOptions === 'object' ? initOrOptions : optionsAfterInit;
  if (options === undefined) {
    return useReactReducer(reducer, initialArgument, init);
  }
  const hookStepsHolder = React.useRef<ReducerHookSteps | undefined>(undefined);
  if (hookStepsHolder.current === undefined) {
    hookStepsHolder.current = createHookSteps();
  }
  const [noteStepsOf, generation, startRender] = hookStepsHolder.current;
  // A new function only for a new reducer: React 16 and 17 call the reducer again for an
  // update they computed as it was dispatched when the reducer they are given has changed
  const reducerThatNotes = React.useMemo(() => noteStepsOf(reducer), [reducer, noteStepsOf]);
  // React starts a render afresh from the hooks it committed, whose generation is an
  // older one, so the render gets steps of its own. When it calls the component again
  // within one render (a dispatch during render, React 19's StrictMode) it hands back the
  // hooks of the first call, and so the same steps
  const [describe, finish, startNoting] = React.useMemo(
    () => startRender(reducerThatNotes),
    [generation()],
  );
  startNoting();
  let stateAndDispatch: [State, (action: unknown) => void] | undefined;
  try {
    stateAndDispatch = useReactReducer(reducerThatNotes, initialArgument, init);
  } finally {
    // (The reducer's calls stop going to these steps, also when it threw: React then
    // throws the render away)
    finish(stateAndDispatch?.[0], false);
  }
  const [state, dispatch] = stateAndDispatch;
  const [dispatchThatNotes, [, , , endCommit, nameCallers]] = useSetterCalls(dispatch);
  // (Every commit that runs effects: the render after it gets steps of its own)
  React.useEffect(() => finish(state, true));
  useCommittedReport('useReducer', options.identify, state, describe, () => nameCallers(true));
  // (After the report: every commit forgets the calls, also one that changed nothing)
  React.useEffect(() => endCommit(false));
  return [state, dispatchThatNotes];
}

/** React's `useReducer`, with one signature for `init` given or not (React's types have two). */
function useReactReducer<State>(
  reducer: Reducer<State>,
  initialArgument: unknown,
  init: ((initialArgument: unknown) => State) | undefined,
): [State, (action: unknown) => void] {
  return (React.useReducer as ReactUseReducer)(reducer, initialArgument, init);
}
