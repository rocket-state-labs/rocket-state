// CartView.tsx: the page. Two product buttons, a coupon button, the item count and the total.
import React from 'react';
import { useCart, type CartLine } from './cartStore.ts';

const fuelCell: CartLine = { id: 'fuel-cell', name: 'Fuel cell', priceCents: 4000 };
const helmet: CartLine = { id: 'helmet', name: 'Helmet', priceCents: 2500 };

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function CartView() {
  const add = useCart((cart) => cart.add);
  const applyCoupon = useCart((cart) => cart.applyCoupon);
  const itemCount = useCart((cart) => cart.items.length);
  const coupon = useCart((cart) => cart.coupon);
  const totalCents = useCart((cart) => cart.totalCents);

  return (
    <main>
      <button onClick={() => add(fuelCell)}>Add fuel cell</button>
      <button onClick={() => add(helmet)}>Add helmet</button>
      <button onClick={() => applyCoupon('ORBIT10')}>Apply ORBIT10</button>
      <p data-testid="count">Items: {itemCount}</p>
      {coupon !== null && <p data-testid="coupon">{coupon.code} applied</p>}
      <p data-testid="total">Total {dollars(totalCents)}</p>
    </main>
  );
}
