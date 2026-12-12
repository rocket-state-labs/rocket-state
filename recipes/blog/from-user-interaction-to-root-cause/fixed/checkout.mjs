// #region file
// checkout.mjs: the three stores of a checkout page, and the code that keeps them in step.
import { QueryClient } from '@tanstack/query-core';
import { devtools } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import { zustandReporter } from 'rocket-state/adapters/zustand';

const PRICES = { 'fuel-cell': 40, antenna: 25 };

export function createCheckout({ fetchShippingQuote }) {
  // Server data, by key: what the shipping service answered, for each number of items.
  const queryClient = new QueryClient();
  if (process.env.NODE_ENV !== 'production') {
    reportQueryClient(queryClient, { identify: 'Queries' });
  }

  // What the customer is buying.
  const cart = createStore()(
    devtools(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/added'),
      })),
    ),
  );

  // What the page shows: the step, and the shipping quote it displays.
  const ui = createStore()(
    devtools(
      zustandReporter({ identify: 'Ui' })((set) => ({
        step: 'cart',
        shipping: null,
        // #region ui
        // Each write gets a name: the third argument of set(). The reporter (a
        // Rocket State middleware, code that wraps the store) sends every write
        // and its name to the MCP server.
        goTo: (step) => set({ step }, false, 'ui/stepChanged'),
        setShipping: (shipping) => set({ shipping }, false, 'ui/shippingCopied'),
        // #endregion ui
      })),
    ),
  );

  // #region refresh
  // Ask the shipping service what the current number of items costs to send,
  // and show it.
  async function refreshShipping(count) {
    const quote = await queryClient.query({
      queryKey: ['shipping', count],
      queryFn: () => fetchShippingQuote(count),
    });
    // #region fix
    // Only the newest request may write: an answer for an older cart stays in
    // the cache, unshown.
    if (count !== cart.getState().items.length) return;
    ui.getState().setShipping(quote);
    // #endregion fix
  }
  cart.subscribe((state, previous) => {
    if (state.items.length !== previous.items.length) {
      refreshShipping(state.items.length);
    }
  });
  // #endregion refresh

  // What the "Place order" button would charge.
  const total = () =>
    cart.getState().items.reduce((sum, item) => sum + PRICES[item], 0) +
    (ui.getState().shipping?.cost ?? 0);

  return { cart, ui, queryClient, total };
}
// #endregion file
