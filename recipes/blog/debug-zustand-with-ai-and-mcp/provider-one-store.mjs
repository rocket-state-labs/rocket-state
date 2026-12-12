// provider-one-store.mjs: the fix. One store: the drawer reads the store the Add button writes to.
import { Fragment, createElement as h } from 'react';
import { useCart } from './stores.mjs';

export function CartProvider({ children }) {
  return h(Fragment, null, children);
}

// #region fix
export function useCartItems() {
  return useCart((cart) => cart.items);
}
// #endregion fix
