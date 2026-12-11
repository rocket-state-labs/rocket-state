import { createActorReport } from './actorReport';
import type { ReportXStateActorOptions, XStateActor } from './xstateTypes';

/**
 * Reports an XState actor that is already made, and every event of its system, to the
 * MCP session that is on. Returns the function that ends it.
 *
 * ```ts
 * const checkout = createActor(checkoutMachine).start();
 * reportXStateActor(checkout, { identify: 'Checkout' });
 * // In a component, with `@xstate/react`:
 * const checkoutRef = useActorRef(checkoutMachine);
 * useEffect(() => reportXStateActor(checkoutRef, { identify: 'Checkout' }), [checkoutRef]);
 * ```
 *
 * Hand it the root actor, the one `createActor()` made: its children (invoked and spawned)
 * are shown inside it, under one label. It sees what happens from the call on;
 * `xstateInspector()`, handed to `createActor()`, sees the actor from its first event.
 *
 * What the agent is shown, and why each event is reported, is said on `xstateInspector()`:
 * the two share all of it, but for following a second root. What this one adds: it
 * attaches an inspection observer to the actor's system (`actor.system.inspect()`) as it
 * is called, and reads the actor's snapshot and its children's when a session first reads
 * it (as it is called, if one is on) and as every session starts, since a system announces
 * none of the actors it already has. An actor whose system cannot be inspected is shown at
 * those times only. The function it returns ends the label and removes the observer; on
 * XState 5.0.0 to 5.13.x an observer cannot be removed, and it stays attached to the
 * system, doing nothing. The report does not end when the actor stops or is done:
 * `@xstate/react` stops an actor at unmount and may start the same one again, and the last
 * snapshot is worth showing. In a component, the effect's cleanup ends it (under React's
 * StrictMode: once as the component mounts, the label then connected again).
 */
export function reportXStateActor(
  actor: XStateActor,
  options: ReportXStateActorOptions,
): () => void {
  const report = createActorReport(options, false);
  let inspection: unknown;
  try {
    // (An observer object: before 5.14.0 a function is taken and never called)
    inspection = actor.system.inspect({ next: report.next });
  } catch {
    // An actor that cannot be inspected is reported as it is connected, and at each
    // session's start
  }
  report.connect(actor);
  return () => {
    report.stop();
    (inspection as { unsubscribe?: () => void } | undefined)?.unsubscribe?.();
  };
}
