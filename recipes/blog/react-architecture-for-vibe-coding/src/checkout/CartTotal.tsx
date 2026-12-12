// checkout/CartTotal.tsx
import { Satellite } from 'rocket-state/react';
import { cartTotalInCents$ } from './state.ts';

export function CartTotal() {
  return (
    <p>
      Total:{' '}
      <Satellite identify="Cart total view">
        {() => `$${(cartTotalInCents$.get() / 100).toFixed(2)}`}
      </Satellite>
    </p>
  );
}
