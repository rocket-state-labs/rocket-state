// stores.ts: the shop's Zustand stores. The cart reports under the label "Cart", the drawer's open
// state under "Ui".
import { create, type StateCreator } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export interface Cart {
  items: string[];
  add: (item: string) => void;
  clear: () => void;
}

export interface Ui {
  cartOpen: boolean;
  toggleCart: () => void;
}

const cartState: StateCreator<Cart, [['zustand/devtools', never]]> = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
  // No name given: the write is reported with no action
  clear: () => set({ items: [] }),
});

// #region hook
// A hook store, made once when the module loads
export const useCart = create<Cart>()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));
// #endregion hook

// #region factory
export function createCartStore() {
  return createStore<Cart>()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));
}
// #endregion factory

export const uiStore = createStore<Ui>()(
  devtools(
    zustandReporter({ identify: 'Ui' })((set) => ({
      cartOpen: false,
      toggleCart: () => set((ui) => ({ cartOpen: !ui.cartOpen }), false, 'ui/toggledCart'),
    })),
  ),
);
