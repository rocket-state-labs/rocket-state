// pod-cart.ts: the same slice's reducer in a reducer pod, with the computed count and the badge
// satellite, as an app runs it. With pods in the app, the bridge the pods use starts the session.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { addToCart } from './cartPod.ts';
import type { CartItem } from './cartSlice.ts';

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
