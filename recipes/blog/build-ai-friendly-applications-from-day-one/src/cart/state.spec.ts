import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { restorePods } from 'rocket-state';
import { addItem, cart$, checkout, itemCount$, saveForLater, totalCents$ } from './state.ts';

afterEach(() => {
  restorePods();
});

describe('the cart', () => {
  it('counts two of the same item as two', () => {
    addItem('fuel-cell');
    addItem('fuel-cell');

    assert.equal(itemCount$.get(), 2);
    assert.deepEqual(cart$.lines.get(), [{ sku: 'fuel-cell', quantity: 2 }]);
  });

  it('adds up the total from the lines', () => {
    addItem('fuel-cell');
    addItem('antenna');

    assert.equal(totalCents$.get(), 6500);
  });

  it('moves a saved item out of the cart, it does not copy it', () => {
    addItem('fuel-cell');
    addItem('antenna');

    saveForLater('fuel-cell');

    assert.deepEqual(cart$.savedForLater.get(), ['fuel-cell']);
    assert.deepEqual(cart$.lines.get(), [{ sku: 'antenna', quantity: 1 }]);
    assert.equal(itemCount$.get(), 1);
  });

  it('refuses to check out an empty cart, with a reason', () => {
    assert.equal(checkout(), false);
    assert.equal(cart$.checkoutError.get(), 'The cart is empty');
  });

  it('starts every test from an empty cart', () => {
    assert.equal(itemCount$.get(), 0);
    assert.deepEqual(cart$.savedForLater.get(), []);
  });
});
