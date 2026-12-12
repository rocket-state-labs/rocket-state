import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export interface Product {
  id: string;
  name: string;
  price: number;
}

export interface CartState {
  items: Product[];
  total: number;
  add: (product: Product) => void;
}

// #region store
// cartStore.ts
export const cartStore = createStore<CartState>()(
  zustandReporter({ identify: 'Cart' })((set) => ({
    items: [],
    total: 0,
    add: (product) =>
      set((cart) => ({ items: [...cart.items, product], total: cart.total + product.price })),
  })),
);
// #endregion store

// How a component reads the cart and is told when it changes
export function useCart<Selected>(select: (cart: CartState) => Selected): Selected {
  return useStore(cartStore, select);
}
