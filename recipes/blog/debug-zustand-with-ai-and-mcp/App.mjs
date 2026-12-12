// App.mjs: the page. The header's count and the Add button read the hook store; the drawer reads
// the cart through `useCartItems`, which the provider in use supplies. Written with
// `createElement`, so Node runs it as it is.
import { createElement as h, useMemo } from 'react';
import { useStore } from 'zustand';
import { uiStore, useCart } from './stores.mjs';

function Header() {
  const toggleCart = useStore(uiStore, (ui) => ui.toggleCart);
  const count = useCart((cart) => cart.items.length);
  return h(
    'header',
    null,
    h('button', { type: 'button', 'data-testid': 'open-cart', onClick: toggleCart }, 'Cart'),
    h('span', { 'data-testid': 'cart-badge' }, count),
  );
}

function ProductList() {
  const add = useCart((cart) => cart.add);
  return h(
    'button',
    { type: 'button', 'data-testid': 'add-fuel-cell', onClick: () => add('fuel-cell') },
    'Add a fuel cell',
  );
}

function makeCartDrawer(useCartItems) {
  return function CartDrawer() {
    const isOpen = useStore(uiStore, (ui) => ui.cartOpen);
    const items = useCartItems();
    if (!isOpen) return null;
    return h(
      'aside',
      { 'data-testid': 'cart-drawer' },
      h('h2', null, `Cart (${items.length})`),
      h('ul', null, ...items.map((item, position) => h('li', { key: position }, item))),
    );
  };
}

/** The page, with the provider and the drawer's reading of the cart that `parts` gives. */
export function App({ CartProvider, useCartItems }) {
  const CartDrawer = useMemo(() => makeCartDrawer(useCartItems), [useCartItems]);
  return h(CartProvider, null, h(Header), h(ProductList), h(CartDrawer));
}
