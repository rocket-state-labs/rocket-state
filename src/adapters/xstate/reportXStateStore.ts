import { reportState, type StateReport } from '../reportedState';
import { createInspectionReport, readLiveSnapshot } from './inspectionReport';
import { copyStoreSnapshot, describeStoreSnapshot } from './storeState';
import type { ReportXStateOptions, XStateInspectionObserver } from './xstateTypes';

/** What `subscribe` and `inspect` return, for a store and an atom alike. */
export interface XStateSubscription {
  unsubscribe(): void;
}

/** What a store and an atom of XState Store both have. */
export interface XStateSubscribable {
  subscribe(observer: { next: () => void }): XStateSubscription;
}

/**
 * A store of XState Store, made with `createStore()` in any major: `send` tells it from
 * an atom. It has `inspect` from 2.2.0 on.
 */
export interface XStateStore extends XStateSubscribable {
  send(event: never): void;
  inspect?: ((observer: XStateInspectionObserver) => XStateSubscription) | undefined;
}

/**
 * An atom of XState Store: `createAtom()`, a computed atom, `createAsyncAtom()`,
 * `store.select(...)`.
 */
export interface XStateAtom<Value> extends XStateSubscribable {
  get(): Value;
}

/**
 * The options of a store's report. `select` is given the store's whole snapshot as plain
 * data (every field a string names), and returns what is shown instead of the default.
 */
export type ReportXStateStoreOptions = ReportXStateOptions<Readonly<Record<string, unknown>>>;

/** The options of an atom's report: `select` is given what the atom holds. */
export type ReportXStateAtomOptions<Value> = Omit<ReportXStateOptions<Value>, 'ignoreEvent'>;

/** What a store shows: what `select` makes of its snapshot, or the default. */
function describeStore(snapshot: unknown, options: ReportXStateStoreOptions): unknown {
  const { select } = options;
  return select === undefined
    ? describeStoreSnapshot(snapshot)
    : select(copyStoreSnapshot(snapshot));
}

/** A store that has `inspect`: XState Store tells it of every event it is sent. */
function reportInspectedStore(
  store: XStateStore,
  inspect: NonNullable<XStateStore['inspect']>,
  options: ReportXStateStoreOptions,
): () => void {
  const report = createInspectionReport({
    source: 'xstateStore',
    identify: options.identify,
    ignoreEvent: options.ignoreEvent,
    describe: (root, readSnapshot) => describeStore(readSnapshot(root), options),
    watchesActors: false,
    findsRoot: false,
  });
  // (Attached before the report connects: what the store tells an observer as it is
  // attached is what the report shows as it connects)
  const inspection = inspect.call(store, { next: report.next });
  report.connect(store);
  return () => {
    report.stop();
    inspection.unsubscribe();
  };
}

/**
 * A store without `inspect` (before 2.2.0), or an atom: what it holds after each change,
 * with no action. It is subscribed to as a session first reads it, not before (a
 * subscription makes a computed atom compute), and until the report ends.
 */
function reportSubscribedStore(
  store: XStateSubscribable,
  identify: string,
  describe: () => unknown,
): () => void {
  let subscription: XStateSubscription | undefined;
  let stateReport: StateReport | undefined;
  function readValue(): unknown {
    subscription ??= store.subscribe({ next: () => stateReport?.reportChange() });
    return describe();
  }
  stateReport = reportState('xstateStore', identify, readValue);
  return () => {
    stateReport?.stopReporting();
    subscription?.unsubscribe();
  };
}

/**
 * Reports a store of XState Store (`@xstate/store`), or one of its atoms, to the MCP
 * session that is on. Returns the function that ends it.
 *
 * ```ts
 * const cart = createStore({ context: { items: [] }, on: { add: (context, event) => ... } });
 * reportXStateStore(cart, { identify: 'Cart' });
 * reportXStateStore(cart.select((context) => context.items.length), { identify: 'Cart size' });
 * ```
 *
 * A store's value is `{ status, context }`, with `output` and `error` when it has them,
 * and `hydrated` for a store the `persist` extension made. What extensions add beside
 * them (`past` and `future`, or `events` and `undoStack`, of `undoRedo`; the event lists
 * of `persist`: whole histories that grow with every change) is left out; `select` is
 * given the whole snapshot as plain data (every field a string names, not the `persist`
 * extension's symbols) and returns what is shown instead. `store.with(extension)` makes a new store: report that
 * one. An atom's value is what `get()` returns, through `select` when it is given.
 *
 * Each report of a store, from `@xstate/store` 2.2.0 on (`store.inspect()`), has the
 * event it was sent as its action. Every send is reported, also one that changed nothing
 * or whose type no transition handles (XState Store tells an inspector of it). A
 * hydration of the `persist` extension has the action `{ type: '__persist.rehydrate' }`
 * and the origin `persist` (the event carries the raw stored text, which is not shown).
 * `ignoreEvent` keeps an event's name out (see its own comment). Before 2.2.0, and for an
 * atom, a change is reported after it is made, with no action: a store of 1.x to 2.1
 * tells its subscribers of every send, and each is reported, as is every computation of a
 * computed atom. The server keeps none of these reports that changed nothing: `status`
 * counts them (`unchangedReportsNotStored`).
 *
 * Not shown: the events a store emits (`emit`, `store.on`), its effects
 * (`enqueue.effect`), the events a transition sends on with `enqueue.trigger` (one
 * report, of the event that started it), and a send that a transition or a schema
 * refused by throwing (the store is not told).
 *
 * It never throws into the store, and does nothing while no session is on: an inspection
 * observer is attached as it is called and returns at once; an atom, or a store before
 * 2.2.0, is subscribed to when a session first reads it. Works with `@xstate/store` 1.0.0
 * and later (`@xstate/store-react` hands over the same stores).
 */
export function reportXStateStore(
  store: XStateStore,
  options: ReportXStateStoreOptions,
): () => void;
export function reportXStateStore<Value>(
  atom: XStateAtom<Value>,
  options: ReportXStateAtomOptions<Value>,
): () => void;
export function reportXStateStore(
  store: XStateStore | XStateAtom<unknown>,
  options: ReportXStateStoreOptions | ReportXStateAtomOptions<unknown>,
): () => void {
  if (!('send' in store)) {
    const { select } = options as ReportXStateAtomOptions<unknown>;
    return reportSubscribedStore(store, options.identify, () =>
      select === undefined ? store.get() : select(store.get()),
    );
  }
  const storeOptions = options as ReportXStateStoreOptions;
  const inspect = store.inspect;
  if (typeof inspect === 'function') {
    return reportInspectedStore(store, inspect, storeOptions);
  }
  return reportSubscribedStore(store, options.identify, () =>
    describeStore(readLiveSnapshot(store), storeOptions),
  );
}
