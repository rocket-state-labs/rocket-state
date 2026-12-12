// provider-app.tsx: a shop whose cart lives in a Context provider, as many apps write it. The one
// difference from plain React: useReducer and useState come from rocket-state/adapters/react and
// take a label as one more argument.
import { createContext, useContext, useMemo, type Dispatch, type ReactNode } from 'react';
import { useReducer, useState } from 'rocket-state/adapters/react';

// #region provider
type CartAction = { type: 'added'; item: string };
const cartReducer = (items: string[], action: CartAction) => [...items, action.item];

const ShopContext = createContext<{
  items: string[];
  theme: string;
  dispatch: Dispatch<CartAction>;
} | null>(null);

export function ShopProvider({ children }: { children: ReactNode }) {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [theme] = useState('dark', { identify: 'Theme' });
  const value = useMemo(() => ({ items, theme, dispatch }), [items, theme, dispatch]);
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
// #endregion provider

export function CartBadge() {
  const { items } = useContext(ShopContext)!;
  return <span>Cart ({items.length})</span>;
}

export function AddButton() {
  const { dispatch } = useContext(ShopContext)!;
  return (
    <button onClick={() => dispatch({ type: 'added', item: 'fuel-cell' })}>Add a fuel cell</button>
  );
}
