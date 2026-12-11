/**
 * The actions that led to a committed state of a reducer hook.
 *
 * React gives the hook no word of which actions a commit applied: it may call a reducer
 * more than once for one action (StrictMode, a render it threw away and did again, an
 * update replayed after an urgent one), and apply several actions in one render. So
 * the reducer React is given notes every step it takes (the state before, the action,
 * the state after), and the commit follows them back from the state it shows to the
 * state reported before it. A step of a render React threw away leads to a state no
 * commit shows, and is never followed.
 */
export interface ReducerStep {
  previousState: unknown;
  action: unknown;
  nextState: unknown;
}

/**
 * How many steps wait for a commit at most. Each commit takes the steps it used, so only
 * steps no commit shows (renders thrown away again and again) could pile up.
 */
const MOST_STEPS_KEPT = 100;

/** `reducer`, noting each step that changed the state. It calls `reducer` once per call. */
export function noteStepsOf<State>(
  reducer: (previousState: State, action: unknown) => State,
  steps: ReducerStep[],
): (previousState: State, action: unknown) => State {
  return (previousState, action) => {
    const nextState = reducer(previousState, action);
    // (An action that changes nothing is not part of any change: React commits nothing)
    if (!Object.is(nextState, previousState)) {
      if (steps.push({ previousState, action, nextState }) > MOST_STEPS_KEPT) {
        steps.shift();
      }
    }
    return nextState;
  };
}

/**
 * What led from `reportedState` to `committedState`: the one action, or `{ batched }`
 * with every action in the order React applied them when one render applied several.
 * `undefined` when no step leads there. The steps it used are taken off the list, and
 * so are those before them; the steps after them belong to a render still to come.
 */
export function takeActionsBetween(
  steps: ReducerStep[],
  reportedState: unknown,
  committedState: unknown,
): unknown {
  const actions: unknown[] = [];
  let stateReached = committedState;
  let newestStepUsed = -1;
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (Object.is(stateReached, reportedState)) {
      break;
    }
    const step = steps[index];
    if (Object.is(step.nextState, stateReached)) {
      newestStepUsed = Math.max(newestStepUsed, index);
      actions.unshift(step.action);
      stateReached = step.previousState;
    }
  }
  steps.splice(0, newestStepUsed + 1);
  if (actions.length > 1) {
    return { batched: actions };
  }
  return actions[0];
}
