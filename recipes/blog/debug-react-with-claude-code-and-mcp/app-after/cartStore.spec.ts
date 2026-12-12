// cartStore.spec.ts: the cart's total, tested on the store alone, with no React and no session.
// Node's own test runner runs it: tsx --test cartStore.spec.ts
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { useCart, type CartLine } from './cartStore.ts';

const fuelCell: CartLine = { id: 'fuel-cell', name: 'Fuel cell', priceCents: 4000 };
const helmet: CartLine = { id: 'helmet', name: 'Helmet', priceCents: 2500 };

describe('the cart total', () => {
  beforeEach(() => {
    useCart.setState(useCart.getInitialState(), true);
  });

  it('is the sum of the items when there is no coupon', () => {
    useCart.getState().add(fuelCell);
    useCart.getState().add(helmet);
    assert.equal(useCart.getState().totalCents, 6500);
  });

  // #region test
  it('takes the coupon off an item added after the coupon was applied', () => {
    useCart.getState().add(fuelCell);
    useCart.getState().applyCoupon('ORBIT10');
    assert.equal(useCart.getState().totalCents, 3600);

    useCart.getState().add(helmet);
    assert.equal(useCart.getState().totalCents, 5850);
  });
  // #endregion test

  it('takes the coupon off an item added before the coupon was applied', () => {
    useCart.getState().add(fuelCell);
    useCart.getState().add(helmet);
    useCart.getState().applyCoupon('ORBIT10');
    assert.equal(useCart.getState().totalCents, 5850);
  });
});
