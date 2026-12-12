// checkout/state.ts: a value derived from two features lives in a third module,
// so catalog and cart never import each other and there is no cycle to untangle.
import { pod } from 'rocket-state';
import { cart$ } from '../cart/state.ts';
import { catalog$ } from '../catalog/state.ts';

// A computed pod: worked out from the cart and the catalog, never written, never stored twice.
// A line whose product the catalog does not have yet adds nothing.
// #region derived
export const cartTotalInCents$ = pod(
  () => {
    const products = catalog$.data.get() ?? [];
    return cart$.lines.get().reduce((total, line) => {
      const product = products.find((candidate) => candidate.id === line.productId);
      return total + (product?.priceInCents ?? 0) * line.quantity;
    }, 0);
  },
  { identify: 'Cart total' },
);
// #endregion derived
