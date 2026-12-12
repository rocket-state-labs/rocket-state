// provider-app.mjs: a shop whose cart lives in a Context provider, as many apps write it. The one
// difference from plain React: useReducer and useState come from rocket-state/adapters/react and
// take a label as one more argument.
import { createContext, createElement, useContext, useMemo } from 'react';
import { useReducer, useState } from 'rocket-state/adapters/react';

// #region provider
const cartReducer = (items, action) => [...items, action.item];
/** @type {{ items: string[], theme: string, dispatch: (action: { type: string, item: string }) => void }} */
const emptyShop = { items: [], theme: 'dark', dispatch: () => {} };
const ShopContext = createContext(emptyShop);

export function ShopProvider({ children = null }) {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [theme] = useState('dark', { identify: 'Theme' });
  const value = useMemo(() => ({ items, theme, dispatch }), [items, theme, dispatch]);
  return createElement(ShopContext.Provider, { value }, children);
}
// #endregion provider

export function CartBadge() {
  const { items } = useContext(ShopContext);
  return createElement('span', null, `Cart (${items.length})`);
}

export function AddButton() {
  const { dispatch } = useContext(ShopContext);
  const add = () => dispatch({ type: 'added', item: 'fuel-cell' });
  return createElement('button', { onClick: add }, 'Add a fuel cell');
}
