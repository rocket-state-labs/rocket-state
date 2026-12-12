// provider-two-stores.mjs: the bug. The provider makes a cart of its own, and the drawer reads it.
import { createContext, createElement as h, useContext, useState } from 'react';
import { useStore } from 'zustand';
import { createCartStore } from './stores.mjs';

const CartContext = createContext(/** @type {ReturnType<typeof createCartStore> | null} */ (null));

// #region provider
export function CartProvider({ children }) {
  const [store] = useState(createCartStore); // a second Cart, made when the provider mounts
  return h(CartContext.Provider, { value: store }, children);
}
// #endregion provider

export function useCartItems() {
  const store = useContext(CartContext);
  if (store === null) throw new Error('useCartItems is used outside <CartProvider>');
  return useStore(store, (cart) => cart.items);
}
