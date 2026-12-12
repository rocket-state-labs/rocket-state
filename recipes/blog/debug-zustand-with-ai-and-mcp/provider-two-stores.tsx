// provider-two-stores.tsx: the bug. The provider makes a cart of its own, and the drawer reads it.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { createCartStore, type Cart } from './stores.ts';

const CartContext = createContext<ReturnType<typeof createCartStore> | null>(null);

// #region provider
export function CartProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createCartStore); // a second Cart, made when the provider mounts
  return <CartContext.Provider value={store}>{children}</CartContext.Provider>;
}
// #endregion provider

export function useCartItems(): Cart['items'] {
  const store = useContext(CartContext);
  if (store === null) throw new Error('useCartItems is used outside <CartProvider>');
  return useStore(store, (cart) => cart.items);
}
