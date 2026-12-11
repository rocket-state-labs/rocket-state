import type { ReduxMiddlewareApi } from './reduxReporter';
import type { ReduxAction } from './reduxOptions';
import { isSameState } from './reduxState';

/**
 * Returns what the reporter runs, for one store, for everything dispatched to it: it
 * passes it on, and reports each action in the order the reducers ran it, with the
 * state it left (`reportAction`), and each dispatch the rest of the chain threw for,
 * with what threw (`reportFailure`). Something that is not an action (`isAction`
 * false: a thunk, a promise) is passed on and reported only if the chain throws for it.
 *
 * That order is not the order the dispatches return in. Redux calls the store's
 * listeners inside `dispatch`, after the reducers, so an action a listener dispatches is
 * through the reducers before the dispatch that woke the listener has returned; and a
 * middleware placed after the reporter may dispatch before it passes an action on, or
 * after. The reporter is handed only `getState`, so it places each action by what the
 * state did: a change it finds as another action arrives was made by the innermost
 * action still being dispatched (its reducers have run), and the change found as an
 * action's dispatch returns was made by that action, after the ones dispatched inside
 * it. A failure is placed as the dispatch throws. The reports wait until the outermost
 * dispatch returns, then leave in that order.
 */
export function reportActionsInOrder(
  api: ReduxMiddlewareApi,
  reportAction: (action: ReduxAction | undefined, stateLeft: unknown, sameObject?: true) => void,
  reportFailure: (dispatched: unknown, error: unknown) => void,
): (next: (dispatched: unknown) => unknown, dispatched: unknown, isAction: boolean) => unknown {
  /** The state the last action placed left. */
  let statePlaced = api.getState();
  /**
   * Every dispatch under way, innermost last: its action until the action is placed, then
   * `undefined`. The first slot stands for no dispatch at all.
   */
  const actionsUnderWay: unknown[] = [undefined];
  /** The reports placed, in order, that wait for the outermost dispatch to return. */
  const placedReports: Array<() => void> = [];
  /**
   * What the last failure placed threw (at first, an object nothing throws). An error
   * goes on out of every dispatch around the one it was thrown in (a listener's
   * dispatch, then the action that woke the listener): it is reported once, for the
   * innermost.
   */
  let errorPlaced: unknown = {};

  function readState(): unknown {
    try {
      return api.getState();
    } catch {
      // Redux 4 and later refuse while a reducer runs: a reducer that dispatches, which
      // Redux then refuses itself, with an error of its own
      return statePlaced;
    }
  }

  /**
   * Places an action (`undefined` for a change no action made) with the state it left,
   * at the end or at `position`. A state that is the one before, or holds the same
   * top-level values (the `combineReducers` of Redux 1 and 2 makes a new object every
   * time), is reported as the same object: content that changed all the same was
   * changed in place, which the store's subscribers do not see.
   */
  function placeAction(
    action: unknown,
    stateBefore: unknown,
    stateLeft: unknown,
    position = placedReports.length,
  ): void {
    const sameObject = isSameState(stateBefore, stateLeft) || undefined;
    // (The reporter hands over objects with a `type` only)
    placedReports.splice(position, 0, () =>
      reportAction(action as ReduxAction | undefined, stateLeft, sameObject),
    );
  }

  function placeFailure(dispatched: unknown, error: unknown): void {
    if (error !== errorPlaced) {
      errorPlaced = error;
      placedReports.push(() => reportFailure(dispatched, error));
    }
  }

  /** Places a change made since the last action was placed, as a new action arrives. */
  function placeChangeSoFar(): void {
    const stateNow = readState();
    if (stateNow !== statePlaced) {
      // The innermost dispatch under way made it, and its reducers have run. If its
      // action is placed already, or none is under way, the change was made past the
      // reporter (by `replaceReducer()`, which runs the new reducers past the
      // middleware), and is placed without an action
      const innermost = actionsUnderWay.length - 1;
      placeAction(actionsUnderWay[innermost], statePlaced, stateNow);
      statePlaced = stateNow;
      actionsUnderWay[innermost] = undefined;
    }
  }

  /** Sends what was placed, once the outermost dispatch has returned. */
  function sendPlacedReports(): void {
    // (Each report shows the state its action left, which the store has moved past when
    // the report leaves after the actions dispatched inside that one)
    if (actionsUnderWay.length === 1) {
      for (const sendReport of placedReports.splice(0)) {
        sendReport();
      }
    }
  }

  /** Passes on what is no action; the chain may still throw for it (Redux refuses it). */
  function passOn(next: (dispatched: unknown) => unknown, dispatched: unknown): unknown {
    try {
      return next(dispatched);
    } catch (error) {
      placeFailure(dispatched, error);
      throw error;
    } finally {
      sendPlacedReports();
    }
  }

  return (next, dispatched, isAction) => {
    if (!isAction) {
      return passOn(next, dispatched);
    }
    placeChangeSoFar();
    const stateBefore = statePlaced;
    const placeBefore = placedReports.length;
    actionsUnderWay.push(dispatched);
    let hasThrown = false;
    let thrownError: unknown;
    // (`finally`: an action whose reducers throw must leave the dispatches under way as
    // they were, or every later action would be placed wrong)
    try {
      return next(dispatched);
    } catch (error) {
      hasThrown = true;
      thrownError = error;
      // (The very error, rethrown: the app's own handling of it is as before)
      throw error;
    } finally {
      // Not placed yet by an action dispatched inside it
      if (actionsUnderWay.pop() !== undefined) {
        const stateNow = readState();
        if (stateNow !== statePlaced) {
          // It changed the state after the actions dispatched inside it, if there were
          // any: a change made before them was placed as the first of them arrived. (A
          // listener that threw after its reducers ran does not hide it either)
          placeAction(dispatched, statePlaced, stateNow);
          statePlaced = stateNow;
        } else if (!hasThrown) {
          // It changed nothing, and goes where it was dispatched, before the actions
          // dispatched inside it: reported too, since the server showing that it changed
          // nothing is often the answer to a question. One whose dispatch threw and
          // changed nothing is reported as the failure alone: its reducers may be what threw
          placeAction(dispatched, stateBefore, stateBefore, placeBefore);
        }
      }
      if (hasThrown) {
        placeFailure(dispatched, thrownError);
      }
      sendPlacedReports();
    }
  };
}
