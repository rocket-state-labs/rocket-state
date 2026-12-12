// inPlace.ts: the cart of the troubleshooting section, with the bug of a store changed where it
// stands: `addInPlace` pushes into the list and gives `set` the very same object back, so Zustand
// tells no listener, and no event follows.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
  addInPlace: (item: string) => void;
}

export const cart = createStore<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((state) => ({ items: [...state.items, item] }), false, 'cart/add'),
      // #region in-place
      addInPlace: (item) =>
        set(
          (state) => {
            state.items.push(item);
            return state;
          },
          false,
          'cart/addInPlace',
        ),
      // #endregion in-place
    })),
  ),
);
