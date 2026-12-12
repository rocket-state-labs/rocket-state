// cart.ts: the Orbit Supply cart, one Zustand store, reported to the MCP server as "Cart".
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export interface CartLine {
  id: string;
  name: string;
  price: number;
  qty: number;
}

interface Cart {
  items: CartLine[];
  addItem: (line: CartLine) => void;
}

// #region store
export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      addItem: (line) => set((cart) => ({ items: [...cart.items, line] }), false, 'addItem'),
    })),
  ),
);
// #endregion store
