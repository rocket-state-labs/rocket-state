// stores.ts: the two stores of the Orbit Supply shop. Each reports under a label of its own.
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

interface Ui {
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
}

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
    })),
  ),
);

// #region ui
export const useUi = create<Ui>()(
  devtools(
    zustandReporter({ identify: 'Ui' })((set) => ({
      drawerOpen: false,
      openDrawer: () => set({ drawerOpen: true }, false, 'drawer/opened'),
      closeDrawer: () => set({ drawerOpen: false }, false, 'drawer/closed'),
    })),
  ),
);
// #endregion ui
