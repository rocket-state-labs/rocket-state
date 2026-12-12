// Shop.tsx: the page. A button adds a fuel cell, a badge shows how many items are in the cart, a
// form applies a coupon, and a total shows what the cart costs with it.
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

function CartBadge() {
  const count = useCart((cart) => cart.items.length);
  return <b data-shop="badge">{count}</b>;
}

function CouponForm() {
  const applyCoupon = useCart((cart) => cart.applyCoupon);
  const [code, setCode] = React.useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        applyCoupon(code);
      }}
    >
      <input data-shop="coupon" value={code} onChange={(event) => setCode(event.target.value)} />
      <button type="submit" data-shop="apply">
        Apply
      </button>
    </form>
  );
}

// ORBIT10 takes 10% off
function Total() {
  const total = useCart((cart) => {
    const subtotal = cart.items.reduce((sum, line) => sum + line.price * line.qty, 0);
    return cart.coupon === 'ORBIT10' ? subtotal * 0.9 : subtotal;
  });
  return <span data-shop="total">${total.toFixed(2)}</span>;
}

export function Shop() {
  return (
    <main>
      <header>
        <CartBadge />
      </header>
      <AddButton />
      <CouponForm />
      <Total />
    </main>
  );
}
