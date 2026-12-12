// CatalogList.tsx: the product list, with a category menu and an "In stock only" checkbox.
import React from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { Catalog, Category } from './catalog.ts';

export function CatalogList({ store }: { store: StoreApi<Catalog> }) {
  const products = useStore(store, (catalog) => catalog.products);
  const filters = useStore(store, (catalog) => catalog.filters);
  const setCategory = useStore(store, (catalog) => catalog.setCategory);
  const toggleInStock = useStore(store, (catalog) => catalog.toggleInStock);

  // #region filter
  const visibleProducts = products.filter(
    (product) =>
      (filters.category === undefined || product.category === filters.category) &&
      (!filters.inStockOnly || product.inStock),
  );
  // #endregion filter

  return (
    <section>
      <select
        aria-label="Category"
        value={filters.category ?? 'all'}
        onChange={(event) =>
          setCategory(event.target.value === 'all' ? undefined : (event.target.value as Category))
        }
      >
        <option value="all">All</option>
        <option value="fuel">Fuel</option>
        <option value="hull">Hull</option>
        <option value="crew">Crew</option>
      </select>
      <label>
        <input type="checkbox" checked={filters.inStockOnly} onChange={toggleInStock} />
        In stock only
      </label>
      <ul>
        {visibleProducts.map((product) => (
          <li key={product.id}>{product.name}</li>
        ))}
      </ul>
    </section>
  );
}
