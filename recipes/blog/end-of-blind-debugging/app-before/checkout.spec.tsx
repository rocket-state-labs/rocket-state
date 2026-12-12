// #region file
// checkout.spec.tsx: the regression test. One click on "Place order" places one order.
// Run:  NODE_ENV=production node --import tsx --test checkout.spec.tsx
import '../dom.ts';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Checkout } from './Checkout.tsx';
import { useOrders } from './orders.ts';

describe('placing an order', () => {
  it('places exactly one order for one click on "Place order"', async () => {
    const root = createRoot(document.getElementById('root')!);
    await act(async () => root.render(<Checkout />));

    await act(async () =>
      (document.querySelector('[data-shop="place"]') as HTMLButtonElement).click(),
    );

    // #region assert
    assert.equal(useOrders.getState().orders.length, 1);
    // #endregion assert
  });
});
// #endregion file
