// #region snippet
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

type Cart = { items: string[]; add: (item: string) => void };

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) =>
        set((cart) => ({ items: [...cart.items, item] }), false, 'cart/added'),
    })),
  ),
);
// #endregion snippet
