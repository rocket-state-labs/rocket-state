// cart.ts: client state belongs to a Zustand store, with the reporter inside devtools.
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import type { Product } from './catalog.ts';

export interface CartLine {
  productId: string;
  quantity: number;
}

interface CartStore {
  lines: CartLine[];
  addToCart: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
}

// #region store
export const useCart = create<CartStore>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      lines: [],
      addToCart: (productId) =>
        set(
          (cart) => {
            const exists = cart.lines.some((line) => line.productId === productId);
            return {
              lines: exists
                ? cart.lines.map((line) =>
                    line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
                  )
                : [...cart.lines, { productId, quantity: 1 }],
            };
          },
          false,
          'cart/addToCart',
        ),
      setQuantity: (productId, quantity) =>
        set(
          (cart) => ({
            lines: cart.lines
              .map((line) => (line.productId === productId ? { ...line, quantity } : line))
              .filter((line) => line.quantity > 0),
          }),
          false,
          'cart/setQuantity',
        ),
      clearCart: () => set({ lines: [] }, false, 'cart/clearCart'),
    })),
  ),
);

// Derived values are plain functions of the two sources. Nothing stores them, so nothing can go stale.
export function selectItemCount(lines: readonly CartLine[]): number {
  return lines.reduce((count, line) => count + line.quantity, 0);
}

export function selectTotalInCents(
  lines: readonly CartLine[],
  products: readonly Product[],
): number {
  return lines.reduce((total, line) => {
    const product = products.find((candidate) => candidate.id === line.productId);
    return total + (product?.priceInCents ?? 0) * line.quantity;
  }, 0);
}
// #endregion store
