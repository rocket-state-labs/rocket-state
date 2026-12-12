// giftStore.ts: the cart of the gift shop, a Zustand store reported to the MCP server as "Cart".
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const MAX_NOTE_LENGTH = 40;

interface GiftCart {
  items: string[];
  giftNote: string;
  add: (item: string) => void;
  setGiftNote: (note: string) => void;
}

// #region store
export const useCart = create<GiftCart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      giftNote: '',
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      setGiftNote: (note) => set({ giftNote: note }, false, 'giftNote/set'),
    })),
  ),
);
// #endregion store
