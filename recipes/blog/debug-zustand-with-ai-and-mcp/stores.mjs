// stores.mjs: the shop's Zustand stores. The cart reports under the label "Cart", the drawer's
// open state under "Ui".
import { create } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

/** @type {import('zustand').StateCreator<{ items: string[], add: (item: string) => void, clear: () => void }, [['zustand/devtools', never]]>} */
const cartState = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
  // #region unnamed
  clear: () => set({ items: [] }),
  // #endregion unnamed
});

// #region hook
// A hook store, made once when the module loads
export const useCart = create()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));
// #endregion hook

// #region factory
export function createCartStore() {
  return createStore()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));
}
// #endregion factory

export const uiStore = createStore()(
  devtools(
    zustandReporter({ identify: 'Ui' })((set) => ({
      cartOpen: false,
      toggleCart: () => set((ui) => ({ cartOpen: !ui.cartOpen }), false, 'ui/toggledCart'),
    })),
  ),
);
