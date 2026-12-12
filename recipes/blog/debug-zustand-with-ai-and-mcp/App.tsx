// App.tsx: the page. The header's count and the Add button read the hook store; the drawer reads
// the cart through `useCartItems`, which the provider in use supplies.
import { useMemo, type ComponentType, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { uiStore, useCart } from './stores.ts';

export interface CartParts {
  CartProvider: ComponentType<{ children: ReactNode }>;
  useCartItems: () => string[];
}

function Header() {
  const toggleCart = useStore(uiStore, (ui) => ui.toggleCart);
  const count = useCart((cart) => cart.items.length);
  return (
    <header>
      <button type="button" data-testid="open-cart" onClick={toggleCart}>
        Cart
      </button>
      <span data-testid="cart-badge">{count}</span>
    </header>
  );
}

function ProductList() {
  const add = useCart((cart) => cart.add);
  return (
    <button type="button" data-testid="add-fuel-cell" onClick={() => add('fuel-cell')}>
      Add a fuel cell
    </button>
  );
}

function makeCartDrawer(useCartItems: () => string[]) {
  return function CartDrawer() {
    const isOpen = useStore(uiStore, (ui) => ui.cartOpen);
    const items = useCartItems();
    if (!isOpen) return null;
    return (
      <aside data-testid="cart-drawer">
        <h2>Cart ({items.length})</h2>
        <ul>
          {items.map((item, position) => (
            <li key={position}>{item}</li>
          ))}
        </ul>
      </aside>
    );
  };
}

export function App({ CartProvider, useCartItems }: CartParts) {
  const CartDrawer = useMemo(() => makeCartDrawer(useCartItems), [useCartItems]);
  return (
    <CartProvider>
      <Header />
      <ProductList />
      <CartDrawer />
    </CartProvider>
  );
}
