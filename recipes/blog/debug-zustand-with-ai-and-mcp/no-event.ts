// no-event.ts: the two cases where a Zustand store reports no event, or no name. A write that
// changes the state in place and returns it, and stores handed over with reportZustandStore().
import { create, type StateCreator } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore, zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

interface Cart {
  items: string[];
  add: (item: string) => void;
  pushInPlace: (item: string) => void;
}

const cartState: StateCreator<Cart, [['zustand/devtools', never]]> = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
  pushInPlace: (item) =>
    set(
      (cart) => {
        cart.items.push(item);
        return cart;
      },
      false,
      'cart/pushInPlace',
    ),
});

export const cart = create<Cart>()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));

// Stores reported without the middleware: a hook store and a vanilla store
export const hookStore = create(() => ({ cartOpen: false }));
export const vanillaStore = createStore(() => ({ coupon: null as string | null }));
reportZustandStore(hookStore, { identify: 'HookUi' });
reportZustandStore(vanillaStore, { identify: 'VanillaShop' });
