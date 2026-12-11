import { reportState } from '../reportedState';
import { reportSyncStatus } from './syncStatus';

/**
 * What Legend-State hands a listener of `onChange`, as far as this adapter reads it.
 * Version 3 says whether the change came from the remote data of a sync plugin
 * (`isFromSync`) or from what a persistence plugin had saved on the device
 * (`isFromPersist`); versions 1 and 2 say neither. (Before 1.0.0 a listener was handed
 * the value itself, not an object that describes the change: those releases are not
 * supported.)
 */
export interface LegendChange {
  /**
   * What the observable holds after the change. (Declared so that the listener
   * parameters of versions 1 and 2, which have neither flag, still fit this type; the
   * adapter reads `peek()`, which is the same value, at connect and after a change alike.)
   */
  value: unknown;
  isFromSync?: boolean | undefined;
  isFromPersist?: boolean | undefined;
}

/**
 * The part of a Legend-State observable this adapter uses. Every observable has it, in
 * versions 1, 2 and 3: one made with `observable()`, a child of one
 * (`state$.cart`), one that holds a primitive or an array, and a `computed()`.
 */
export interface LegendObservable {
  /** The raw value, read without tracking. */
  peek(): unknown;
  onChange(listener: (change: LegendChange) => void): () => void;
}

/**
 * What Legend-State 1.10.0 to 2.x set while they apply loaded data: `internal.globalState`
 * of `@legendapp/state`. `isLoadingLocal` is `true` while a change comes from the copy a
 * persistence plugin keeps on the device, and `isLoadingRemote` while it comes from the
 * remote, until the listeners of that change have run.
 */
export interface LegendLoadingState {
  readonly isLoadingLocal?: boolean;
  readonly isLoadingRemote?: boolean;
}

export interface ReportLegendObservableOptions {
  /** The name the MCP server shows the observable under, as a pod's `identify` is. */
  identify: string;
  /**
   * For versions 1.10.0 to 2.x, whose listeners are not told where a change came from:
   * `internal.globalState` of `@legendapp/state` (the adapter imports nothing of it).
   * A change made while it says data is loading is reported with the origin `persist`
   * or `sync`, as version 3 says by itself. It is read as each change is reported.
   */
  loadingState?: LegendLoadingState | undefined;
  /**
   * The observable's sync state, reported beside it under the label `<identify> sync`:
   * `syncState(todos$)` in version 3, `todos$.state` after `persistObservable()` in
   * version 2 (in 2.0.0, the second item of the pair `persistObservable()` returns), what
   * `persistObservable()` returns in version 1.
   */
  syncState?: LegendObservable | undefined;
}

/** Where a change came from, where Legend-State says so: `sync`, `persist`, or nothing. */
function originOfChange(
  change: LegendChange,
  loadingState: LegendLoadingState | undefined,
): string | undefined {
  // (The flags are read by their names as strings: they are Legend-State's)
  if (change.isFromSync === true || loadingState?.['isLoadingRemote'] === true) {
    return 'sync';
  }
  if (change.isFromPersist === true || loadingState?.['isLoadingLocal'] === true) {
    return 'persist';
  }
  return undefined;
}

/**
 * Reports what a Legend-State observable holds, and every change of it, to the MCP
 * session that is on: `reportLegendObservable(state$, { identify: 'Shop' })`. Returns
 * the function that ends it: while a session is on, the server is told the label ended
 * (and `<identify> sync` with it). It works with Legend-State 1.2.0 and later, and with the
 * pre-releases of version 3 from 3.0.0-alpha.35 on (every 3.0.0-beta), and imports
 * nothing of any of them. (1.0.0 and 1.1.0 make no observable of a `Map` or a `Set`.)
 *
 * A change anywhere inside the observable is reported (`state$.cart.items[0].qty`
 * changing is a report of `state$`), once per `set()` or once per `batch()`. Legend-State
 * names no action for a change. In version 3 a change Legend-State marks as coming from
 * its sync layer is reported with the origin `sync`: remote data (a load, a `refresh()`,
 * a realtime update), the server's answer to a save, a revert after a failed save, a
 * `reset()`. One it marks as loaded from a persistence plugin is reported with
 * `persist`; a plugin that reads synchronously (`localStorage`, MMKV) makes no such
 * change, its data is the observable's first value. Versions 1.10.0 to 2.x say the same
 * of loaded data (`persist` from the device, `sync` from the remote) when the app hands
 * over `internal.globalState` as `loadingState`.
 *
 * Where a local-first app is stuck is its sync state, which `syncState` reports beside
 * the observable under the label `<identify> sync`:
 * `reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) })`
 * (version 3), `{ ..., syncState: todos$.state }` (version 2; in 2.0.0, the second item of
 * the pair `persistObservable()` returns), or what `persistObservable()` returns
 * (version 1). It shows the flags the sync state has of
 * `isPersistLoaded`, `isLoaded`, `isPersistEnabled`, `isSyncEnabled`, `isGetting`,
 * `isSetting`, `numPendingGets`, `numPendingSets`, `lastSync` and `error` (version 3),
 * and of `isLoadedLocal`, `isLoaded`, `isLoadedRemote`, `isEnabledLocal`,
 * `isEnabledRemote`, `error`, `remoteError` and `dateModified` (versions 1 and 2), as
 * Legend-State gives them, and reports every flip; not its functions nor its counters of
 * loads under way. Versions 1 and 2 change no flag as a save starts or ends; the error
 * there is the one a remote plugin sets. Beside the flags is `pendingChanges`,
 * Legend-State's pending list (what `getPendingChanges()` returns, which only returns
 * it): by Legend-State's path (`'items/1'`), each entry as `{ previous, value }`
 * (`previous` is `null` where there was none; `value` is the whole value for a write of
 * the observable itself), and `{}` when it is empty. Legend-State fills it a moment
 * after a change and tells nobody, so it is read again a task after every change of the
 * observable (while a session is on) and reported if it is another, and at every flip.
 * It is the list of changes queued for the remote, which is not the list of changes not
 * yet saved: version 3 from its betas takes a change off after a save that does not fail
 * (and not if the path was written again meanwhile, or the plugin lists it in
 * `failedChanges`); 3.0.0-alpha releases do so only for an observable that is also
 * persisted on the device; versions 1 and 2 only after the remote plugin's save
 * resolves to an object (a plugin of `{ get, set }` functions, and the fetch and query
 * plugins, resolve to nothing), and even then a saved change can stay listed. What
 * `syncState` costs: a listener on the sync state from connect on, and while a session
 * is on one timer a task after each change of the observable (several changes in one
 * task share it), which reads the list; the function returned ends both.
 *
 * The observable `trackHistory()` returns (`@legendapp/state/history` in versions 1 and
 * 2, `@legendapp/state/helpers/trackHistory` in version 3), and the `undos$` and
 * `redos$` of version 3's `undoRedo()`, are reported as they are.
 *
 * Listening activates a lazy observable, as any listener does: a `computed()`, and in
 * version 3 an observable made of a function, `linked()` or `synced()`, runs or starts
 * loading as it is connected, even while no session is on, and keeps it active until
 * reporting stops (a synced observable goes on syncing, its realtime subscription
 * included, after the app's last observer of it is gone). A function inside a version 3
 * observable (a computed child) is reported as a function until something reads it, and
 * by its value from then on.
 *
 * In versions 1 and 2 an observable placed inside another (in the value given to
 * `observable()` or to a parent's `set()`, at any depth) stays there as the observable
 * itself, linked to nothing: `get()` returns it, and a change of it is no change of the
 * outer one. While it is there the report shows no value of it: an observable of an
 * object or a list, whose keys are observables too, cannot be written, and the outer
 * observable is reported as `{ __type: 'Unserializable' }`; one of a primitive is
 * written as Legend-State's own object (its `_node`, and from 1.4.0 its bound methods).
 * Report the inner one under a label of its own. (A child's `set(prices$)` and
 * `assign()` store its value, and version 3 links it: both are reported by their
 * value.) Before 1.9.0 the same is true of a `computed()` placed inside an observable.
 * In version 1 a promise placed inside an observable stays a promise, and is reported
 * as one (`{ __type: 'Promise' }`).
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
  const syncStatus =
    options.syncState && reportSyncStatus(`${options.identify} sync`, options.syncState);
  const stopListening = observable.onChange((change) => {
    stateReport.reportChange(undefined, originOfChange(change, options.loadingState));
    syncStatus?.checkPendingChangesSoon();
  });
  return () => {
    stopListening();
    stateReport.stopReporting();
    syncStatus?.stop();
  };
}
