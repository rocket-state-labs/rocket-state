// Shop.tsx: the page. A button adds a fuel cell, a badge shows how many items are in the cart,
// and a total shows what they cost.
import React from 'react';
import { useCart } from './cart.ts';

const FUEL_CELL = { id: 'fuel-cell', name: 'Fuel cell', price: 40, qty: 1 };

function AddButton() {
  const addItem = useCart((cart) => cart.addItem);
  return (
    <button data-shop="add" onClick={() => addItem(FUEL_CELL)}>
      Add to cart
    </button>
  );
}

// #region badge
function CartBadge() {
  // #region fix
  const count = useCart((cart) => cart.items.length);
  // #endregion fix
  return <b data-shop="badge">{count}</b>;
}
// #endregion badge

function Total() {
  const total = useCart((cart) => cart.items.reduce((sum, line) => sum + line.price * line.qty, 0));
  return <span data-shop="total">${total.toFixed(2)}</span>;
}

export function Shop() {
  return (
    <main>
      <header>
        <CartBadge />
      </header>
      <AddButton />
      <Total />
    </main>
  );
}
