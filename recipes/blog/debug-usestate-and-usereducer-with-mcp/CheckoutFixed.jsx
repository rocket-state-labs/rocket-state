// CheckoutFixed.jsx: a cart, a coupon box and a total, with the hooks that hold them labelled.
import { useMemo, useReducer, useState } from 'rocket-state/adapters/react';

const PRICES = { 'fuel-cell': 40, antenna: 20 };

function cartReducer(items, action) {
  return action.type === 'added' ? [...items, action.item] : items;
}

function AddButton({ item, onAdd }) {
  return <button onClick={onAdd}>Add {item}</button>;
}

function ApplyButton({ onApply }) {
  return <button onClick={onApply}>Apply</button>;
}

// #region fix
// The coupon box: what the shopper has typed so far, and a button that applies it.
function CouponForm({ onApply }) {
  const [draft, setDraft] = useState('', { identify: 'Coupon draft' });
  return (
    <>
      <input value={draft} onChange={(event) => setDraft(event.target.value)} />
      <ApplyButton onApply={() => onApply(draft)} />
    </>
  );
}
// #endregion fix

export function Checkout() {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  const total = useMemo(
    () => {
      const sum = items.reduce((amount, item) => amount + PRICES[item], 0);
      return coupon === 'ORBIT10' ? Math.round(sum * 0.9) : sum;
    },
    [items, coupon],
    { identify: 'Total' },
  );

  return (
    <>
      <AddButton item="fuel-cell" onAdd={() => dispatch({ type: 'added', item: 'fuel-cell' })} />
      <AddButton item="antenna" onAdd={() => dispatch({ type: 'added', item: 'antenna' })} />
      <CouponForm onApply={setCoupon} />
      <p>Coupon: {coupon || 'none'}</p>
      <p>Total ${total}</p>
    </>
  );
}
