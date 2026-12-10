/**
 * Undo, redo and jumping to any earlier state.
 *
 * The gap it fills: Redux DevTools can show a past state of your pods, but stepping
 * back in its timeline does not write that state into your app, and the MCP tools
 * only read. Zustand's devtools middleware time-travels, and Legend-State has
 * `undoRedo`. Here, going back is your own code, and short: a pod's values are
 * immutable snapshots, so the history is a list of references, with no copying.
 */
import { pod, type Pod, type ReadonlyPod } from 'rocket-state';

export interface History<Value> {
  undo(): void;
  redo(): void;
  /** Go to step `index` of `steps$` (0 is the oldest state still kept). */
  jumpTo(index: number): void;
  /** Every state still kept, oldest first, and which of them is current. */
  steps$: ReadonlyPod<{ states: Value[]; current: number; canUndo: boolean; canRedo: boolean }>;
  /** Stops recording. */
  stop(): void;
}

// #region snippet
export function trackHistory<Value>(pod$: Pod<Value>, limit = 100): History<Value> {
  let states: Value[] = [pod$.peek()];
  let current = 0;
  /** The value a jump is putting back: its change is the jump itself, not a new step. */
  let travellingTo: { value: Value } | undefined;
  const steps$ = pod({ states, current, canUndo: false, canRedo: false }, { restorable: false });
  const publish = (): void =>
    steps$.set({ states, current, canUndo: current > 0, canRedo: current < states.length - 1 });

  const [stop] = pod$.onChange((value) => {
    if (travellingTo !== undefined && Object.is(travellingTo.value, value)) {
      travellingTo = undefined;
      return;
    }
    // A new change after going back drops the states that were ahead
    states = [...states.slice(0, current + 1), value].slice(-limit);
    current = states.length - 1;
    publish();
  });

  function jumpTo(index: number): void {
    if (index < 0 || index >= states.length || index === current) {
      return;
    }
    current = index;
    travellingTo = { value: states[index] };
    pod$.set(states[index]);
    publish();
  }

  return { undo: () => jumpTo(current - 1), redo: () => jumpTo(current + 1), jumpTo, steps$, stop };
}
// #endregion snippet
