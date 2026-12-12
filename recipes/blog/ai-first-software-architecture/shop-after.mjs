// #region file
// shop-after.mjs: two small stores, one meaning per field, every write named. The catalog owns
// the product the page shows; the cart owns the line being inspected.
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

// #region stores
export const catalog = createStore()(
  devtools(
    zustandReporter({ identify: 'Catalog' })((set) => ({
      selectedProductId: null,
      selectProduct: (id) => set({ selectedProductId: id }, false, 'catalog/selected'),
    })),
  ),
);

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      inspectedLine: null,
      addItem: (id) => set((s) => ({ items: [...s.items, id] }), false, 'cart/added'),
      inspectLine: (index) => set({ inspectedLine: index }, false, 'cart/lineInspected'),
    })),
  ),
);
// #endregion stores

// The product page reads the catalog alone.
const pageTitle = () => products[catalog.getState().selectedProductId]?.name ?? 'Product not found';
for (const store of [catalog, cart])
  store.subscribe(() => console.log(`product page: ${pageTitle()}`));

// The same three actions of the shopper.
export const clicks = [
  () => catalog.getState().selectProduct('fuel-cell'),
  () => cart.getState().addItem('fuel-cell'),
  () => cart.getState().inspectLine(0),
];
// #endregion file
