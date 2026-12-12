// provider-one-store.tsx: the fix. One store: the drawer reads the store the Add button writes to.
import type { ReactNode } from 'react';
import { useCart, type Cart } from './stores.ts';

export function CartProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

// #region fix
export function useCartItems(): Cart['items'] {
  return useCart((cart) => cart.items);
}
// #endregion fix
