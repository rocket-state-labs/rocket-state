import { reportState, type StateReport } from '../reportedState';
import type { ReduxMiddlewareApi } from './reduxReporter';

/** One action placed in the order the reducers ran: what it was, and the state it left. */
type PlacedAction = [action: unknown, stateLeft: unknown];

/**
 * Connects one store, and returns what the reporter runs for every action that reaches
 * it: it passes the action on, and reports it in the order the reducers ran it, with
 * the state it left.
 *
 * That order is not the order the dispatches return in. Redux calls the store's
 * listeners inside `dispatch`, after the reducers, so an action a listener dispatches is
 * through the reducers before the dispatch that woke the listener has returned; and a
 * middleware placed after the reporter may dispatch before it passes an action on, or
 * after. The reporter is handed only `getState`, so it places each action by what the
 * state did: a change it finds as another action arrives was made by the innermost
 * action still being dispatched (its reducers have run), and the change found as an
 * action's dispatch returns was made by that action, after the ones dispatched inside
 * it. The reports wait until the outermost dispatch returns, then leave in that order.
 */
export function reportActionsInOrder(
  api: ReduxMiddlewareApi,
  identify: string,
  storeReports: Set<StateReport>,
): <Dispatched>(next: (action: Dispatched) => unknown, action: Dispatched) => unknown {
  // A report shows the state its action left, which the store has moved past when the
  // report leaves after the actions dispatched inside that one
  let isSendingPlaced = false;
  let stateOfReport: unknown;
  const stateReport = reportState('redux', identify, () =>
    isSendingPlaced ? stateOfReport : api.getState(),
  );
  storeReports.add(stateReport);

  /** The state the last action placed left. */
  let statePlaced = api.getState();
  /**
   * Every dispatch under way, innermost last: its action until the action is placed, then
   * `undefined`. The first slot stands for no dispatch at all.
   */
  const actionsUnderWay: unknown[] = [undefined];
  /** The actions placed, in order, that wait for the outermost dispatch to return. */
  const placedActions: PlacedAction[] = [];

  function readState(): unknown {
    try {
      return api.getState();
    } catch {
      // Redux 4 and later refuse while a reducer runs: a reducer that dispatches, which
      // Redux then refuses itself, with an error of its own
      return statePlaced;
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
      statePlaced = stateNow;
      placedActions.push([actionsUnderWay[innermost], stateNow]);
      actionsUnderWay[innermost] = undefined;
    }
  }

  function sendPlacedActions(): void {
    isSendingPlaced = true;
    for (const [action, stateLeft] of placedActions) {
      stateOfReport = stateLeft;
      stateReport.reportChange(action);
    }
    isSendingPlaced = false;
    placedActions.length = 0;
  }

  return (next, action) => {
    placeChangeSoFar();
    const stateBefore = statePlaced;
    const placeBefore = placedActions.length;
    actionsUnderWay.push(action);
    let hasReturned = false;
    // (`finally`: an action whose reducers throw must leave the dispatches under way as
    // they were, or every later action would be placed wrong)
    try {
      const result = next(action);
      hasReturned = true;
      return result;
    } finally {
      // Not placed yet by an action dispatched inside it
      if (actionsUnderWay.pop() !== undefined) {
        const stateNow = readState();
        if (stateNow !== statePlaced) {
          // It changed the state after the actions dispatched inside it, if there were
          // any: a change made before them was placed as the first of them arrived. (A
          // listener that threw after its reducers ran does not hide it either)
          statePlaced = stateNow;
          placedActions.push([action, stateNow]);
        } else if (hasReturned) {
          // It changed nothing, and goes where it was dispatched, before the actions
          // dispatched inside it: reported too, since the server showing that it changed
          // nothing is often the answer to a question. One whose dispatch threw and
          // changed nothing is not reported: its reducers may be what threw
          placedActions.splice(placeBefore, 0, [action, stateBefore]);
        }
      }
      if (actionsUnderWay.length === 1) {
        sendPlacedActions();
      }
    }
  };
}
