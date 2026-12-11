import { isSessionOn, reportState, type StateReport } from './reportedState';

/** What a change was made by, as `describeChange` reads it from the listener's arguments. */
export interface StoreChangeCause {
  /** Shown as the event's action, as a Redux action is. */
  action?: unknown;
  /** Where the write came from: shown as the event's origin. */
  origin?: string | undefined;
}

/**
 * What `subscribe` may return: the function that removes the listener, an object with
 * an `unsubscribe`, `remove` or `destroy` method (RxJS and XState, React Native's
 * events, NgRx's `watchState`), or nothing.
 */
export type StoreSubscription =
  | (() => void)
  | { unsubscribe(): void }
  | { remove(): void }
  | { destroy(): void }
  | undefined
  | void;

export interface ReportStoreOptions<ListenerArguments extends unknown[] = unknown[]> {
  /** The name the MCP server shows the store under, as a pod's `identify` is. */
  identify: string;
  /**
   * Called with what the library hands its listener, at a change reported to a session
   * that is on: what it returns is reported as the change's cause. A change for which it
   * returns nothing, or throws, is reported without one.
   */
  describeChange?:
    ((...listenerArguments: ListenerArguments) => StoreChangeCause | undefined) | undefined;
}

/** Ends a subscription of whichever shape `subscribe` returned. */
function endSubscription(subscription: StoreSubscription): void {
  const methods = subscription as Partial<Record<'unsubscribe' | 'remove' | 'destroy', unknown>>;
  const end =
    typeof subscription === 'function'
      ? subscription
      : (methods?.unsubscribe ?? methods?.remove ?? methods?.destroy);
  // (Called on the subscription, as a method of a class needs; and only if it is a
  // function, so that no shape of subscription throws)
  (end as { call?: (thisArgument: unknown) => void } | undefined)?.call?.(subscription);
}

/**
 * Reports any store to the MCP session that is on, by the two functions React's
 * `useSyncExternalStore` takes: `subscribe`, which is given a listener, and
 * `getSnapshot`, which returns what the store holds now. Returns the function that
 * ends it.
 *
 * ```ts
 * reportStore(cart.subscribe, cart.getSnapshot, { identify: 'Cart' });
 * // An XState actor, whose `subscribe` returns a subscription:
 * reportStore((listener) => actor.subscribe(listener), () => actor.getSnapshot().context, {
 *   identify: 'Checkout',
 * });
 * // A library that tells its listener what happened: the change is reported with it
 * reportStore((listener) => queryCache.subscribe(listener), () => readQueries(queryCache), {
 *   identify: 'Queries',
 *   describeChange: (event: QueryCacheNotifyEvent) => ({ action: { type: event.type } }),
 * });
 * ```
 *
 * It is for a store of the app's own, and for a library that has no adapter of its own:
 * the adapters of Redux, Zustand, MobX and the others report what caused a change where
 * their library says. Here the server shows what changed, and what caused it where
 * `describeChange` says.
 *
 * Without a session it calls nothing of the store: `subscribe` is called when a session
 * first reads the store (at the call, if one is on, or as one starts), since a listener
 * can cost the app or change what it does (it mounts a Nanostores store, starts a cold
 * observable). From then on it stays subscribed, through the end of that session and
 * any that follow, until the function it returned is called: no adapter hears a session
 * end. `getSnapshot` is called only while a session is on: as a session first reads the
 * store, as every session starts, and after every call of the listener. What it returns
 * is written down at once, so a store that changes its state in place is reported as it
 * is then. A session is turned on with `rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well. Nothing is
 * thrown into the store: a `getSnapshot` that throws is one report that is not made.
 *
 * A second store reported under the same label replaces the first, as `reportState` says;
 * the first stays subscribed, reporting nothing, until it changes, which takes the label
 * back (also while no session is on: nothing of the store is read then), or until its
 * own function is called. The
 * function returned ends the subscription and, while a session is on, tells the server
 * that the label ended.
 */
export function reportStore<ListenerArguments extends unknown[] = unknown[]>(
  subscribe: (listener: (...listenerArguments: ListenerArguments) => void) => StoreSubscription,
  // (The two functions are arguments, as `useSyncExternalStore` takes them, and not
  // fields of an object: `getSnapshot` is among the names the build shortens)
  getStoreSnapshot: () => unknown,
  options: ReportStoreOptions<ListenerArguments>,
): () => void {
  let stateReport: StateReport | undefined;
  /**
   * `true` from when `subscribe` has returned until the report is ended. A library that
   * calls its listener as it is added reports nothing then: the snapshot read right
   * after does.
   */
  let isListening = false;
  let subscription: StoreSubscription;

  function listener(...listenerArguments: ListenerArguments): void {
    if (!isListening) {
      return;
    }
    let cause: StoreChangeCause | undefined;
    try {
      // (Read only for a session: with none, a change takes the label back, if another
      // report took it, and reads nothing of the store)
      cause = isSessionOn() ? options.describeChange?.(...listenerArguments) : undefined;
    } catch {
      // A cause that cannot be told: the change is reported without one
    }
    stateReport?.reportChange(cause?.action, cause?.origin);
  }

  // Called only while a session is on, and only while the report is live: the first
  // call is the first session's. (A `subscribe` that threw is tried again at the next)
  function readStore(): unknown {
    if (!isListening) {
      subscription = subscribe(listener);
      isListening = true;
    }
    return getStoreSnapshot();
  }

  const connectedReport = reportState('store', options.identify, readStore);
  // (Set only now: a listener that `getSnapshot` makes the store call as the report
  // connects finds none, and the report made as it connects reads the store after it)
  stateReport = connectedReport;
  return () => {
    isListening = false;
    endSubscription(subscription);
    connectedReport.stopReporting();
  };
}
