import { createActorReport } from './actorReport';
import type { ReportXStateActorOptions, XStateInspectionObserver } from './xstateTypes';

/** An inspection observer for XState's `inspect` option, that reports what it is told. */
export interface XStateInspector extends XStateInspectionObserver {
  /**
   * Ends the report: the label ends, and what the observer is told from then on is not
   * read. (XState keeps an observer handed to `createActor()` for the actor's life)
   */
  stopReporting(): void;
}

/**
 * An observer for XState's own `inspect` option, that reports the actor it is handed to,
 * and every event of its system, to the MCP session that is on.
 *
 * ```ts
 * const checkout = createActor(checkoutMachine, {
 *   inspect: xstateInspector({ identify: 'Checkout' }),
 * }).start();
 * // With `@xstate/react`, made once, outside the component:
 * const inspect = xstateInspector({ identify: 'Checkout' });
 * const [snapshot, send] = useMachine(checkoutMachine, { inspect });
 * <CheckoutContext.Provider options={{ inspect }}>
 * ```
 *
 * It sees the actor from its first event on. (`reportXStateActor()` is for an actor that
 * is already made.) It reports one actor: handed to a second one (an actor made again, by
 * React's StrictMode or for a new machine), it follows the root it last saw process an
 * event, and leaves out the events of the other's system. Give each actor an inspector of
 * its own.
 *
 * **What the agent is shown**, under the label, is the root actor as plain data:
 * `{ value, status, context, tags, handles, output, error, children }`, each field only
 * when the snapshot has it (`tags` when there is one). `children` holds each child by its
 * id (invoked and spawned), shown the same way, with its `src` when that is a string; an
 * actor that is not a machine (a promise, a callback) shows `status`, `context`, `output`,
 * `error` and `input`. Children are shown five levels down and fifty per actor; the rest
 * are counted in `childrenNotShown`. An actor kept in `context` is written as XState writes
 * it, `{ xstate$$type: 1, id }`. Never shown: the machine, the state nodes, the history,
 * the timers. `handles` lists the event types the active states have transitions for,
 * guards not asked, internal ones too (`xstate.after.<delay>.<state>` while a timer waits,
 * `xstate.done.actor.<id>` while a child runs; a parallel machine's regions together): with
 * an event that changed nothing, it tells a guard that refused it (the type is listed) from
 * no state handling it (it is not). It is read from an internal
 * field of the snapshot (`_nodes`; `nodes` in XState 6) and is left out where that field
 * is not there. `select` is given all of this and returns what is shown instead.
 *
 * **Each report** is one event an actor of the system processed, the root's or a
 * child's: its action is the event as XState gave it (`{ type: 'SUBMIT', ... }`; internal
 * ones keep their real types: `xstate.init`, which carries the actor's input,
 * `xstate.done.actor.<id>`, `xstate.error.actor.<id>`, `xstate.after.<delay>.<state>`,
 * `xstate.stop`; `xstate.snapshot.<id>` without the snapshot it carries), and its origin
 * the id of the actor that sent it, when an actor did (none for an event the app sent; a
 * delayed or raised event is the actor's own, and names its id: the `id` option of
 * `createActor()`, or XState's `x:0`). A chain of `always` transitions and raised events is
 * the one report of the event that started it. A child's own last step
 * (`xstate.promise.resolve`) is reported after the step its parent took on it, as XState
 * processes them. React's StrictMode stops the actor and starts it again as it mounts
 * (`@xstate/react`): `xstate.stop` and `xstate.init` are reported. An
 * event that changed nothing is reported too, the state unchanged: no state handles it,
 * or a guard refused it. An event sent to an actor that has stopped (or is `done`, or in
 * `error`) is reported as it arrives, with `notProcessed: '<id> is stopped'` added. An
 * error thrown by an action or a guard of the root puts it in `error` without telling an
 * inspector: it is reported, with the event that caused it, once the events sent with that
 * event are processed (a promise later); a child's reaches its parent as
 * `xstate.error.actor.<id>`. `ignoreEvent` keeps an event's name out (see its own comment).
 *
 * **Not shown**: the events an actor emits (`emit`), the actions it runs, the steps
 * inside one event (microsteps), the guards it asked.
 *
 * What it costs: while no session is on, it is called by XState for every event and
 * returns (having noted the first root it is shown). While one is on, each event of the
 * system builds the plain tree (bounded as above) and is written as JSON once, and each
 * event sent to the root has the root's status read once more a promise later. It never throws into `send()`, which an inspector
 * of XState 5 could. It does nothing that changes the actor: it never subscribes to it,
 * never asks a guard (`can()`), never persists a snapshot. The report lives until
 * `stopReporting()`, also after the actor stopped, as the last snapshot is worth
 * showing. Works with XState 5.0.0 and later; XState 4 is not served (use `reportStore`
 * with `actor.subscribe` and `state.event`).
 */
export function xstateInspector(options: ReportXStateActorOptions): XStateInspector {
  const report = createActorReport(options, true);
  return { next: report.next, stopReporting: report.stop };
}
