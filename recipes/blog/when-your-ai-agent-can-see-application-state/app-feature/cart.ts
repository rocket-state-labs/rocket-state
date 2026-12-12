// cart.ts: the Orbit Supply cart, one Zustand store, reported to the MCP server as "Cart", with a
// coupon whose write is named so it can be found.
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
  coupon: string | null;
  addItem: (line: CartLine) => void;
  applyCoupon: (code: string) => void;
}

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      // #region coupon
      coupon: null,
      applyCoupon: (code) => set({ coupon: code }, false, 'coupon/applied'),
      // #endregion coupon
      addItem: (line) => set((cart) => ({ items: [...cart.items, line] }), false, 'addItem'),
    })),
  ),
);
