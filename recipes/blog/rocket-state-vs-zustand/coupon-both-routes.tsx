// coupon-both-routes.tsx: one session, one click. The same coupon is applied to a Zustand cart
// (reported by its adapter) and to a pod cart (labelled, its total read by a component), side by
// side, so the events of both come from one run.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { origin, pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { usePodValue } from 'rocket-state/react';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import { newRoot } from './dom.ts';

interface Item {
  id: string;
  price: number;
}
interface Cart {
  items: Item[];
  coupon: string;
  add: (item: Item) => void;
  applyCoupon: (code: string) => void;
}

// With pods in the app, the bridge the pods use starts the session, and the adapter reports to it
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

// #region zustand
export const zustandCart = createStore<Cart>()(
  devtools(
    zustandReporter({ identify: 'ZustandCart' })((set) => ({
      items: [],
      coupon: '',
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      applyCoupon: (code) => set({ coupon: code }), // no name given
    })),
  ),
);
// #endregion zustand

// #region pods
export const podCart$ = pod({ items: [] as Item[], coupon: '' }, { identify: 'PodCart' });
const podTotal$ = pod(
  () => {
    const sum = podCart$.items.get().reduce((total, item) => total + item.price, 0);
    return podCart$.coupon.get() === 'ORBIT10' ? sum * 0.9 : sum;
  },
  { identify: 'PodTotal' },
);
function Total() {
  return <b>{usePodValue(podTotal$, { identify: 'Total label' })}</b>;
}
// #endregion pods

const place = newRoot();
const root = createRoot(place);
await act(async () => root.render(<Total />));

// Both carts hold the fuel cell before the coupon, so the coupon's event shows a before and after
const fuelCell = { id: 'fuel-cell', price: 40 };
await act(async () => {
  zustandCart.getState().add(fuelCell);
  podCart$.items.push(fuelCell, origin('AddButton'));
});
console.log(`screen total: ${place.textContent}`);

/** The click: the coupon goes to both carts. */
export async function applyCoupon(code: string): Promise<void> {
  await act(async () => {
    zustandCart.getState().applyCoupon(code);
    podCart$.coupon.set(code, origin('CouponForm'));
  });
  console.log(`screen total: ${place.textContent}`);
}
