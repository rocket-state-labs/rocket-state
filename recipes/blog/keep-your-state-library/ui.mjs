// ui.mjs: the shop's Zustand store, as it was before this article. It reports under the label "Ui".
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const ui = createStore()(
  devtools(
    // #region reporter
    zustandReporter({ identify: 'Ui' })((set) => ({
      cartOpen: false,
      openCart: () => set({ cartOpen: true }, false, 'cart/opened'),
    })),
    // #endregion reporter
  ),
);
