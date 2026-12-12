// one-session-two-kinds.mjs: one session, two kinds of state. The cart stays in Zustand, which
// its adapter reports; a new feature, the shipping fee, is a pod. One click writes both.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { origin, pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { zustandReporter } from 'rocket-state/adapters/zustand';

// With pods in the app, the bridge the pods use starts the session, and the adapter reports to it
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((state) => ({ items: [...state.items, item] }), false, 'cart/add'),
    })),
  ),
);
export const shipping$ = pod({ fee: 0 }, { identify: 'Shipping' });

// #region click
// The click handler: the Zustand store takes the item, the pod takes the new fee.
export function addToCart(item) {
  cart.getState().add(item);
  const total = cart.getState().items.reduce((sum, each) => sum + each.price, 0);
  shipping$.fee.set(total >= 50 ? 0 : 5, origin('AddButton'));
}
// #endregion click
