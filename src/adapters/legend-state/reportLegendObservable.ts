import { reportState } from '../reportedState';

/**
 * What Legend-State hands a listener of `onChange`, as far as this adapter reads it.
 * Version 3 says whether the change came from the remote data of a sync plugin
 * (`isFromSync`) or from what a persistence plugin had saved on the device
 * (`isFromPersist`); version 2 says neither.
 */
export interface LegendChange {
  /**
   * What the observable holds after the change. (Declared so that version 2's
   * listener parameters, which have neither flag, still fit this type; the adapter
   * reads `peek()`, which is the same value, at connect and after a change alike.)
   */
  value: unknown;
  isFromSync?: boolean | undefined;
  isFromPersist?: boolean | undefined;
}

/**
 * The part of a Legend-State observable this adapter uses. Every observable has it, in
 * version 2 and in version 3: one made with `observable()`, a child of one
 * (`state$.cart`), one that holds a primitive or an array, and a `computed()`.
 */
export interface LegendObservable {
  /** The raw value, read without tracking. */
  peek(): unknown;
  onChange(listener: (change: LegendChange) => void): () => void;
}

export interface ReportLegendObservableOptions {
  /** The name the MCP server shows the observable under, as a pod's `identify` is. */
  identify: string;
}

/** Where a change came from, where Legend-State says so: `sync`, `persist`, or nothing. */
function originOfChange(change: LegendChange): string | undefined {
  if (change.isFromSync === true) {
    return 'sync';
  }
  if (change.isFromPersist === true) {
    return 'persist';
  }
  return undefined;
}

/**
 * Reports what a Legend-State observable holds, and every change of it, to the MCP
 * session that is on: `reportLegendObservable(state$, { identify: 'Shop' })`. Returns
 * the function that ends it. It works with Legend-State 2 and 3, and imports nothing
 * of either.
 *
 * A change anywhere inside the observable is reported (`state$.cart.items[0].qty`
 * changing is a report of `state$`), once per `set()` or once per `batch()`. Legend-State
 * names no action for a change. In version 3 a change that a sync plugin's remote data
 * made is reported with the origin `sync`, and one that persisted data made with
 * `persist` (in a batch that mixes both, the first write of the batch decides).
 *
 * Listening activates a lazy observable, as any listener does: a `computed()`, and in
 * version 3 an observable made of a function, `linked()` or `synced()`, runs or starts
 * loading as it is connected, even while no session is on. A function inside a version 3
 * observable (a computed child) is reported as a function until something reads it, and
 * by its value from then on.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the observable.
 */
export function reportLegendObservable(
  observable: LegendObservable,
  options: ReportLegendObservableOptions,
): () => void {
  // `peek()`, not `get()`: a tracked read inside a component or an `observe()` would
  // make it depend on everything the observable holds
  const stateReport = reportState('legend', options.identify, () => observable.peek());
  const stopListening = observable.onChange((change) =>
    stateReport.reportChange(undefined, originOfChange(change)),
  );
  return () => {
    stopListening();
    stateReport.stopReporting();
  };
}
