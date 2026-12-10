import { emitInstrumentationEvent, type ReactionCause } from '../instrumentation';
import type { Origin } from '../origin';

/**
 * Tells Redux DevTools and the MCP server that something happened which is no write and
 * no reaction: `broadcast('checkout started', { cartId }, origin('CheckoutButton'))`.
 * Call it anywhere: an event handler, an effect, a satellite, a middleware, a fetcher.
 *
 * DevTools shows it as the action `broadcast/<name>` with the payload, the state left as
 * it is; the MCP server lists it as an event of that type. Without an `origin(...)` it is
 * named after the labelled satellite or the `launchPods(..., origin(...))` it is called
 * in, as a write would be. `broadcast('saved', origin('Editor'))` has an origin and no
 * payload: an origin in the last place is the origin, as for every write.
 *
 * It does nothing at all until `rocketStateReduxDevTools.enable()` is called: nothing is
 * kept for later, and it never throws into the code that calls it.
 */
export function broadcast(name: string, payload?: unknown, broadcastOrigin?: Origin): void {
  // One comparison while the bridge is off: the arguments are sorted out by the bridge
  // (`describeBroadcast` in `resolveEvent.ts`), so a call costs nothing more here.
  // The payload goes where a reducer's action goes, as the caller's own object that
  // nobody copies, and the origin where a reaction's cause goes, the one other place
  // the core hands on as it is: the core has no place named for either
  emitInstrumentationEvent(
    'broadcast',
    name,
    broadcastOrigin as unknown as ReactionCause | undefined,
    undefined,
    payload,
  );
}
