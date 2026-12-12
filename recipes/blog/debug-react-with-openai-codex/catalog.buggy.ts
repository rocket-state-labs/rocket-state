// catalog.buggy.ts: the catalog's store, with the bug: ticking "In stock only" replaces the filters.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export type Category = 'fuel' | 'hull' | 'crew';

export interface Product {
  id: string;
  name: string;
  category: Category;
  inStock: boolean;
}

export interface Catalog {
  products: Product[];
  filters: Filters;
  setCategory: (category: Category | undefined) => void;
  toggleInStock: () => void;
}

const products: Product[] = [
  { id: 'fuel-cell', name: 'Fuel cell', category: 'fuel', inStock: true },
  { id: 'xenon-tank', name: 'Xenon tank', category: 'fuel', inStock: false },
  { id: 'heat-shield', name: 'Heat shield', category: 'hull', inStock: true },
  { id: 'flight-suit', name: 'Flight suit', category: 'crew', inStock: true },
];

// #region store
export interface Filters {
  category?: Category; // no category means "all categories"
  inStockOnly: boolean;
}

export const catalog = createStore<Catalog>()(
  devtools(
    zustandReporter({ identify: 'Catalog' })((set) => ({
      products,
      filters: { inStockOnly: false },
      setCategory: (category) =>
        set(
          (state) => ({ filters: { ...state.filters, category } }),
          false,
          'filters/categoryChosen',
        ),
      toggleInStock: () =>
        // #region toggle
        set(
          (state) => ({ filters: { inStockOnly: !state.filters.inStockOnly } }),
          false,
          'filters/inStockToggled',
        ),
      // #endregion toggle
    })),
  ),
);
// #endregion store
