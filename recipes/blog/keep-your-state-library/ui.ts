// ui.ts: the shop's Zustand store, as it was before this article. It reports under the label "Ui".
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Ui {
  cartOpen: boolean;
  openCart: () => void;
}

export const ui = createStore<Ui>()(
  devtools(
    // #region reporter
    zustandReporter({ identify: 'Ui' })((set) => ({
      cartOpen: false,
      openCart: () => set({ cartOpen: true }, false, 'cart/opened'),
    })),
    // #endregion reporter
  ),
);
