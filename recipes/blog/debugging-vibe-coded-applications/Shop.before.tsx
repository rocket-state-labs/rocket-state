// Shop.before.tsx: the shop as it was built, with the bug. Shop.tsx is the same file after the fix.
import { cartStore, useCart, type Product } from './cartStore.ts';

export const PRODUCTS: Product[] = [
  { id: 'fuel-cell', name: 'Fuel cell', price: 40 },
  { id: 'antenna', name: 'Antenna', price: 25 },
];

export function Header() {
  const count = useCart((cart) => cart.items.length);
  return (
    <header>
      <h1>Orbit Supply</h1>
      <span data-testid="badge">Cart ({count})</span>
    </header>
  );
}

export function ProductList({ signedIn }: { signedIn: boolean }) {
  return (
    <ul>
      {PRODUCTS.map((product) => (
        <li key={product.id}>
          {product.name}, ${product.price}{' '}
          <button
            // #region handler
            onClick={() => {
              if (!signedIn) return;
              cartStore.getState().add(product);
            }}
            // #endregion handler
          >
            Add {product.name} to cart
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CartPanel({ signedIn }: { signedIn: boolean }) {
  const items = useCart((cart) => cart.items);
  const total = useCart((cart) => cart.total);
  return (
    <section>
      <h2 data-testid="cart-summary">
        Items: {items.length}, total ${total}
      </h2>
      <button disabled={!signedIn}>Pay</button>
    </section>
  );
}

// A shopper who has not signed in
export function App() {
  const signedIn = false;
  return (
    <>
      <Header />
      <ProductList signedIn={signedIn} />
      <CartPanel signedIn={signedIn} />
    </>
  );
}
