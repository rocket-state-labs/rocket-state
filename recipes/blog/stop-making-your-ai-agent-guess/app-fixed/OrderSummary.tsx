// #region file
import { useMemo } from 'react';
import { useOrder } from './orderStore.ts';

const UNIT_PRICE = 40;
const EXPRESS_FEE = 15;

export function OrderSummary() {
  const order = useOrder();
  const subtotal = order.quantity * UNIT_PRICE;
  // Work the total out once per subtotal, not on every render.
  // prettier-ignore
  // #region total
  const total = useMemo(() => subtotal + (order.express ? EXPRESS_FEE : 0), [subtotal, order.express]);
  // #endregion total
  return (
    <section>
      <p>
        Fuel cells x <span data-testid="quantity">{order.quantity}</span>
      </p>
      <label>
        <input
          type="checkbox"
          data-testid="express"
          checked={order.express}
          onChange={(event) => order.setExpress(event.target.checked)}
        />
        Express shipping
      </label>
      <button data-testid="save-note" onClick={() => order.saveNote('Happy launch day')}>
        Save gift note
      </button>
      <button data-testid="toggle-details" onClick={order.toggleDetails}>
        Details
      </button>
      <p data-testid="total">Total ${total.toFixed(2)}</p>
    </section>
  );
}
// #endregion file
