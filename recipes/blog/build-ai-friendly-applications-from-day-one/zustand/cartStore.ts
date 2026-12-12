// cartStore.ts: the same cart in a Zustand store you already have. No pods, no migration.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import { seedCatalog } from '../src/seed.ts';

export interface CartLine {
  sku: string;
  quantity: number;
}

interface Cart {
  lines: CartLine[];
  savedForLater: string[];
  checkoutError: string | null;
  addItem: (sku: string) => void;
  saveForLater: (sku: string) => void;
}

// #region store
export const cartStore = createStore<Cart>()(
  devtools(
    // The label is the name an agent reads. The name given to `set` is the action it reads.
    zustandReporter({ identify: 'Cart' })((set) => ({
      lines: [],
      savedForLater: [],
      checkoutError: null,
      addItem: (sku) =>
        set(
          (cart) => ({
            lines: cart.lines.some((line) => line.sku === sku)
              ? cart.lines.map((line) =>
                  line.sku === sku ? { ...line, quantity: line.quantity + 1 } : line,
                )
              : [...cart.lines, { sku, quantity: 1 }],
            checkoutError: null,
          }),
          false,
          'cart/addItem',
        ),
      // One `set`, so both changes arrive together under one name.
      saveForLater: (sku) =>
        set(
          (cart) => ({
            lines: cart.lines.filter((line) => line.sku !== sku),
            savedForLater: [...cart.savedForLater, sku],
          }),
          false,
          'cart/saveForLater',
        ),
    })),
  ),
);

// #endregion store

// A derived value is a plain function of the state: nothing stores it, so it cannot go stale.
export const selectItemCount = (cart: { lines: CartLine[] }): number =>
  cart.lines.reduce((count, line) => count + line.quantity, 0);
export const selectTotalCents = (cart: { lines: CartLine[] }): number =>
  cart.lines.reduce(
    (sum, line) =>
      sum +
      (seedCatalog.find((product) => product.sku === line.sku)?.unitPriceCents ?? 0) *
        line.quantity,
    0,
  );
