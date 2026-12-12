// agent-session.ts: one app, two kinds of state, one session. The cart is a Legend-State
// observable, reported by the adapter; the wishlist is a Rocket State pod, reported by the engine,
// with an origin on its write and a labelled satellite that reacts to it.
import { computed, observable } from '@legendapp/state';
import { origin, pod, satellite } from 'rocket-state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

interface CartItem {
  id: string;
  qty: number;
}

// With pods in the app, the bridge the pods use starts the session, and the adapter reports to it
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

// Legend-State: the app's cart, and a computed count
export const cart$ = observable({ items: [] as CartItem[] });
export const itemCount$ = computed(() => cart$.items.get().length);
if (process.env.NODE_ENV !== 'production') {
  // #region report
  reportLegendObservable(cart$, { identify: 'Cart (Legend)' });
  // #endregion report
  reportLegendObservable(itemCount$, { identify: 'ItemCount (Legend)' });
}

// Rocket State: the same kind of state, in a pod, and a labelled satellite that reads it
export const wishlist$ = pod({ items: [] as string[] }, { identify: 'Wishlist (pod)' });
satellite(
  () => {
    wishlist$.items.get();
  },
  { identify: 'WishlistBadge' },
);

/** The cart's Add button. */
export function addToCart(id: string): void {
  cart$.items.push({ id, qty: 1 });
}

/** The wishlist's button. */
export function addToWishlist(id: string): void {
  wishlist$.items.push(id, origin('WishlistButton'));
}
