// catalog.ts: server state belongs to TanStack Query, which caches it by key.
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export interface Product {
  id: string;
  name: string;
  priceInCents: number;
}

// The typed boundary is the same function as in the pod version: parse once, here.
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

// #region query
export const productsQuery = {
  queryKey: ['products'],
  queryFn: async (): Promise<Product[]> => {
    const response = await fetch('/api/products');
    if (!response.ok) throw new Error(`products: the server answered ${response.status}`);
    return parseProducts(await response.json());
  },
};

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries' });
}
// #endregion query

// In a component: const { data } = useQuery(productsQuery)
