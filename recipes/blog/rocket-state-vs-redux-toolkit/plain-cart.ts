// plain-cart.ts: where a slice wants no actions, a plain pod written by calls, as an app runs it.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import type { CartItem } from './cartSlice.ts';
import { addToPlainCart } from './plainPod.ts';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

/** What the Add button does. */
export function addItem(item: CartItem): void {
  addToPlainCart(item);
}
