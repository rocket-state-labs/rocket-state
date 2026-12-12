// same-cart-in-zustand.mjs: the same cart kept in a Zustand store, reported by Zustand's
// reporter. The adapter reports the store and the name each write was given; a pod's origin and
// what woke a reaction are not part of what an adapter reports.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((state) => ({ items: [...state.items, item] }), false, 'cart/add'),
    })),
  ),
);

/** What the Add button does. */
export function addToCart(item) {
  cart.getState().add(item);
}
