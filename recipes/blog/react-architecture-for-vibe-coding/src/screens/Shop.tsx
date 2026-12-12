// screens/Shop.tsx: the one place that knows every feature. It wires them together and holds no state.
import { ProductList } from '../catalog/ProductList.tsx';
import { CartBadge } from '../cart/CartBadge.tsx';
import { CartPanel } from '../cart/CartPanel.tsx';
import { addToCart } from '../cart/state.ts';
import { CartTotal } from '../checkout/CartTotal.tsx';

export function Shop() {
  return (
    <main>
      <CartBadge />
      <ProductList onAdd={addToCart} />
      <CartPanel />
      <CartTotal />
    </main>
  );
}
