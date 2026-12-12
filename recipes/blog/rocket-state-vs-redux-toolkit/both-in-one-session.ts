// both-in-one-session.ts: the move one slice at a time. The account stays in Redux, with its
// reporter; the cart has moved to a pod. One session, started by the bridge the pods use, reads
// both.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { addToCart } from './cartPod.ts';
import type { CartItem } from './cartSlice.ts';
import { signedIn, store } from './sessionStore.ts';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

/** What the Add button does. */
export function addItem(item: CartItem): void {
  addToCart(item);
}

// #region click
/** One click: the user signs in (Redux) and adds an antenna (pod). */
export function signInAndAdd(user: string, item: CartItem): void {
  store.dispatch(signedIn(user));
  addToCart(item);
}
// #endregion click
