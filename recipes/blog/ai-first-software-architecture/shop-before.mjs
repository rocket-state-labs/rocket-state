// #region file
// shop-before.mjs: one shared store. The product page reads `selected` as a product id, and two
// features write it: the catalog (an id) and the cart's line inspector (a line number).
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

const products = { 'fuel-cell': { name: 'Fuel cell' }, antenna: { name: 'Antenna' } };

export const shop = createStore()(
  devtools(
    zustandReporter({ identify: 'Shop' })((set) => ({
      items: [],
      selected: null,
      // #region writers
      selectProduct: (id) => set({ selected: id }),
      addItem: (id) => set((s) => ({ items: [...s.items, id] })),
      inspectLine: (index) => set({ selected: index }),
      // #endregion writers
    })),
  ),
);

// The product page: what the shopper sees after each write.
const pageTitle = () => products[shop.getState().selected]?.name ?? 'Product not found';
shop.subscribe(() => console.log(`product page: ${pageTitle()}`));

// The shopper opens the fuel cell, adds it to the cart, and inspects line 0 of the cart.
export const clicks = [
  () => shop.getState().selectProduct('fuel-cell'),
  () => shop.getState().addItem('fuel-cell'),
  () => shop.getState().inspectLine(0),
];
// #endregion file
