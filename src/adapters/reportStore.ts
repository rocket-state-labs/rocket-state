import { reportState } from './reportedState';

export interface ReportStoreOptions {
  /** The name the MCP server shows the store under, as a pod's `identify` is. */
  identify: string;
}

/**
 * Reports any store to the MCP session that is on, by the two functions React's
 * `useSyncExternalStore` takes: `subscribe`, which is given a listener and returns the
 * function that removes it, and `getSnapshot`, which returns what the store holds now.
 * Returns the function that ends it.
 *
 * ```ts
 * reportStore(cart.subscribe, cart.getSnapshot, { identify: 'Cart' });
 * // An XState actor, whose `subscribe` returns a subscription:
 * reportStore(
 *   (listener) => actor.subscribe(listener).unsubscribe,
 *   () => actor.getSnapshot().context,
 *   { identify: 'Checkout' },
 * );
 * ```
 *
 * It is for a store of the app's own, and for a library that has no adapter of its own:
 * the adapters of Redux, Zustand, MobX and the others also report what caused a change
 * where their library says. Here the server shows what changed, and not who asked for it.
 *
 * `getSnapshot` is called as the store is connected, as every session starts, and after
 * every call of the listener, and what it returns is written down at once: a store
 * that changes its state in place is reported as it is then. It does nothing until a
 * session is on (`rocketStateMcp.enable()`, or `rocketStateReduxDevTools.enable({ mcp })`
 * in an app that has pods as well), and it never throws into the store: a `getSnapshot`
 * that throws is one report that is not made.
 */
export function reportStore(
  subscribe: (listener: () => void) => () => void,
  // (The two functions are arguments, as `useSyncExternalStore` takes them, and not
  // fields of an object: `getSnapshot` is among the names the build shortens)
  getStoreSnapshot: () => unknown,
  options: ReportStoreOptions,
): () => void {
  const stateReport = reportState('store', options.identify, getStoreSnapshot);
  const unsubscribe = subscribe(() => stateReport.reportChange());
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
}
