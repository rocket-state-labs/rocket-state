// cart.spec.tsx: the regression test. It clicks "Add to cart" in a rendered page and reads the
// badge, as a user would. Node's own test runner runs it:
//   node --import ../node-jsx.mjs --test cart.spec.tsx
import '../dom.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Shop } from './Shop.tsx';

describe('the cart badge', () => {
  it('shows 1 after "Add to cart" is clicked once', async () => {
    const root = createRoot(document.getElementById('root')!);
    await act(async () => root.render(<Shop />));
    const badge = document.querySelector('[data-shop="badge"]')!;
    assert.equal(badge.textContent, '0');

    // #region click
    await act(async () =>
      (document.querySelector('[data-shop="add"]') as HTMLButtonElement).click(),
    );
    assert.equal(badge.textContent, '1');
    // #endregion click
  });
});
