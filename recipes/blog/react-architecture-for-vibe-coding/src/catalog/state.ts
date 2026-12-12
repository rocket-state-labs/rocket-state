// catalog/state.ts: server state. The server owns the products; this module only holds a copy.
import { asyncPod } from 'rocket-state/async';

export interface Product {
  id: string;
  name: string;
  priceInCents: number;
}

// The typed boundary: the one place that turns what the server sent into a Product[].
// Anything else throws here, so a wrong shape never reaches the rest of the app.
// #region boundary
export function parseProducts(body: unknown): Product[] {
  if (!Array.isArray(body)) throw new Error('products: expected a list');
  return body.map((entry: unknown, index) => {
    const { id, name, priceInCents } = (entry ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof priceInCents !== 'number') {
      throw new Error(`products[${index}]: unexpected shape`);
    }
    return { id, name, priceInCents };
  });
}

async function fetchProducts(): Promise<Product[]> {
  const response = await fetch('/api/products');
  if (!response.ok) throw new Error(`products: the server answered ${response.status}`);
  return parseProducts(await response.json());
}

// An async pod gives data, error, isLoading and isReady as read-only pods, and keeps the
// newest request only. Nothing outside this module can write to it except through fetch().
export const catalog$ = asyncPod(fetchProducts, { identify: 'Catalog' });
// #endregion boundary
