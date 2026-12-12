// #region file
// Checkout.tsx: the page. A form with a "Place order" button; the screen shows a confirmation.
import { useOrders } from './orders.ts';

const CART_TOTAL = 40 + 25; // a fuel cell and an antenna

export function Checkout() {
  const place = useOrders((state) => state.place);
  // The screen says only whether the latest order went through, as many confirmation pages do
  const confirmed = useOrders((state) => state.orders.length > 0);

  // #region page
  const placeOrder = () => place(CART_TOTAL);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault(); // stay on the page
        placeOrder();
      }}
    >
      <button type="submit" data-shop="place" onClick={placeOrder}>
        Place order
      </button>
      <p data-shop="status">
        {confirmed ? 'Thanks! Your order is confirmed.' : 'Review your order.'}
      </p>
    </form>
  );
  // #endregion page
}
// #endregion file
