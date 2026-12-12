// The run "alt": the same slice on the libraries an app may already have (alt/): Zustand for the
// cart, TanStack Query for the products, the adapters reporting both. No pods. The capture's script
// makes the calls; no model takes part.
import '../register.mjs';

const products = [
  { id: 'fuel-cell', name: 'Fuel cell', priceInCents: 4000 },
  { id: 'antenna', name: 'Antenna', priceInCents: 1500 },
];

/** @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session */
export async function play(session) {
  await import('../alt/devtools.ts');
  const { queryClient, productsQuery } = await import('../alt/catalog.ts');
  const { useCart, selectItemCount, selectTotalInCents } = await import('../alt/cart.ts');

  // Only the products request is answered here; the reports to the session go through the real fetch
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith('/api/products')) return realFetch(input, init);
    return new Response(JSON.stringify(products));
  };
  await session.settle(150);

  const status = await session.call('status');
  // The page opens: useQuery(productsQuery) starts the request (here fetchQuery, which useQuery calls)
  const fetched = await queryClient.fetchQuery(productsQuery);
  useCart.getState().addToCart('fuel-cell');
  useCart.getState().addToCart('fuel-cell');
  const { lines } = useCart.getState();
  console.log(
    `derived on read: item count ${selectItemCount(lines)}, total ${selectTotalInCents(lines, fetched)} cents`,
  );
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 200 });
}
