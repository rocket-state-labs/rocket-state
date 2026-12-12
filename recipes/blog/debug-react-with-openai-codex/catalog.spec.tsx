// catalog.spec.tsx: the filters' tests, on the store and on the component in jsdom, with Node's
// own test runner. CATALOG=buggy runs them against the store with the bug:
//   CATALOG=buggy node --import ./node-jsx.mjs --test catalog.spec.tsx
import './dom.ts';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { page, root } from './dom.ts';
import { CatalogList } from './CatalogList.tsx';

const { catalog } =
  process.env.CATALOG === 'buggy'
    ? await import('./catalog.buggy.ts')
    : await import('./catalog.ts');

let mounted: Root | undefined;
afterEach(() => {
  act(() => mounted?.unmount());
  mounted = undefined;
  // Back to the state the store was made with, so each test starts clean
  catalog.setState(catalog.getInitialState(), true);
});

function shownProducts() {
  return [...root.querySelectorAll('li')].map((item) => item.textContent);
}

describe('the catalog filters', () => {
  // #region tests
  it('keeps the chosen category when "in stock only" is switched on', () => {
    catalog.getState().setCategory('fuel');
    catalog.getState().toggleInStock();
    assert.deepEqual(catalog.getState().filters, { category: 'fuel', inStockOnly: true });
  });

  it('shows only the in-stock products of the chosen category', () => {
    mounted = createRoot(root);
    act(() => mounted?.render(<CatalogList store={catalog} />));
    const category = root.querySelector('select') as HTMLSelectElement;
    act(() => {
      category.value = 'fuel';
      category.dispatchEvent(new page.Event('change', { bubbles: true }));
    });
    act(() => (root.querySelector('input') as HTMLInputElement).click());
    assert.deepEqual(shownProducts(), ['Fuel cell']);
  });
  // #endregion tests
});
