// #region file
// shop-named.mjs: the same shared store, each write given a name (the third argument of `set`).
// The product page still reads `selected`, which the line inspector still writes.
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
      selectProduct: (id) => set({ selected: id }, false, 'catalog/selected'),
      addItem: (id) => set((s) => ({ items: [...s.items, id] }), false, 'cart/added'),
      inspectLine: (index) => set({ selected: index }, false, 'cart/lineInspected'),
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
