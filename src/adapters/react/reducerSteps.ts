/**
 * The actions that led to a committed state of a reducer hook.
 *
 * React says nowhere which actions a commit applied. Each render of the hook runs the
 * reducer over the updates still waiting, from the state React last kept; React may
 * throw a render away and run the same updates again, call the reducer twice for one
 * update (StrictMode), replay updates it committed already over one it held back (a
 * transition an urgent update overtook), and in React 16 and 17 call the reducer for an
 * update as it is dispatched. A state alone cannot tell these calls apart: a counter or
 * a toggle comes back to the same value again and again. So every call is noted in the
 * steps of the render that made it, and a commit reads the steps of its own render.
 *
 * (A hook's steps and a render's are tuples of functions: the names of properties
 * survive the minifying of an app's build, and this entry has little room)
 */
type Reducer<State> = (previousState: State, action: unknown) => State;

/** Notes one call of the reducer: the state it was given, the action, and whether it changed the state. */
type NoteCall = (previousState: unknown, action: unknown, hasChanged: boolean) => void;

/** What one render of a reducer hook applied. */
export type RenderSteps = [
  /**
   * Its one action, or `{ batched }` with every action in the order React applied them
   * (the first hundred, and `actionsNotListed` counting those after them when there were
   * more). `undefined` when none of its calls changed the state.
   */
  describe: () => unknown,
  /**
   * Called as React has run the reducer, with the state the render reached (`isCommitted`
   * false), and by every commit of the render that runs effects (`isCommitted` true).
   * After a commit, or a render that ends at the committed state (which React may commit
   * with no effect run, keeping what is on screen, and its hooks with it), the next
   * render gets steps of its own. (So does a dispatch during that render: the actions
   * before it, which changed nothing together, are then not listed)
   */
  finish: (state: unknown, isCommitted: boolean) => void,
  /** The reducer's calls go to these steps until `finish`: call it as React is to run it. */
  startNoting: () => void,
];

/** One reducer hook's steps, from render to render. */
export type ReducerHookSteps = [
  /** `reducer`, noting each call. It calls `reducer` once per call. */
  noteStepsOf: <State>(reducer: Reducer<State>) => Reducer<State>,
  /** Changes whenever the next render must get steps of its own (`useReducer.ts`). */
  generation: () => number,
  /** The steps of a render React starts afresh, which React runs `reducerOfThisRender` in. */
  startRender: (reducerOfThisRender: unknown) => RenderSteps,
];

/** How many actions one report lists at most. */
export const MOST_ACTIONS_LISTED = 100;

/**
 * The action of a report that lists `actions`: the one action, or `{ batched }` with all
 * of them in order, and `actionsNotListed` when that many more were left out.
 * `undefined` when there are none.
 */
export function describeActions(actions: unknown[], actionsNotListed: number): unknown {
  if (actionsNotListed > 0) {
    return { batched: actions, actionsNotListed };
  }
  return actions.length > 1 ? { batched: actions } : actions[0];
}

export function createHookSteps(): ReducerHookSteps {
  let generation = 0;
  let committedState: unknown;
  let noteOfThisRender: NoteCall | undefined;
  // React 16 and 17 call the reducer for an update dispatched to a component that has
  // none waiting at once, outside render, and the renders after it use that state
  // without calling the reducer again if they are given the same one. Such a call, with
  // the reducer that made it, waits here until a commit has applied it. (There is one at
  // most: until that commit React computes no other update at dispatch)
  let eagerCall: [previousState: unknown, action: unknown, reducer: unknown] | undefined;

  function noteStepsOf<State>(reducer: Reducer<State>): Reducer<State> {
    const reducerThatNotes: Reducer<State> = (previousState, action) => {
      const nextState = reducer(previousState, action);
      const hasChanged = !Object.is(nextState, previousState);
      if (noteOfThisRender !== undefined) {
        noteOfThisRender(previousState, action, hasChanged);
      } else if (hasChanged) {
        eagerCall = [previousState, action, reducerThatNotes];
      }
      return nextState;
    };
    return reducerThatNotes;
  }

  function startRender(reducerOfThisRender: unknown): RenderSteps {
    const actions: unknown[] = [];
    let actionsNotListed = 0;
    let lastPreviousState: unknown;
    let lastAction: unknown;
    let didLastCallChange = false;
    const eagerCallSeen = eagerCall;

    const note: NoteCall = (previousState, action, hasChanged) => {
      // React 19's StrictMode calls the reducer twice for each update, one call right
      // after the other with the same state and action, and keeps what the second
      // returns. (Two calls in a row of one render share a state only then: the next
      // starts from what the last returned, unless the last changed nothing)
      if (
        didLastCallChange &&
        Object.is(previousState, lastPreviousState) &&
        Object.is(action, lastAction)
      ) {
        // (The newest action is the last listed, unless some are counted after them)
        if (actionsNotListed > 0) {
          actionsNotListed -= 1;
        } else {
          actions.pop();
        }
      }
      lastPreviousState = previousState;
      lastAction = action;
      didLastCallChange = hasChanged;
      if (!hasChanged) {
        return;
      }
      if (actions.length < MOST_ACTIONS_LISTED) {
        actions.push(action);
      } else {
        actionsNotListed += 1;
      }
    };

    const describe = (): unknown => describeActions(actions, actionsNotListed);

    const finish = (state: unknown, isCommitted: boolean): void => {
      noteOfThisRender = undefined;
      if (isCommitted) {
        committedState = state;
      } else if (!Object.is(state, committedState)) {
        return;
      }
      generation += 1;
      // (A call made at dispatch after this render began is for a later render)
      if (eagerCall === eagerCallSeen) {
        eagerCall = undefined;
      }
    };

    if (eagerCall !== undefined && eagerCall[2] === reducerOfThisRender) {
      note(eagerCall[0], eagerCall[1], true);
    }
    const startNoting = () => {
      noteOfThisRender = note;
    };
    return [describe, finish, startNoting];
  }

  return [noteStepsOf, () => generation, startRender];
}
