import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cartStore, selectItemCount, selectTotalCents } from './cartStore.ts';

afterEach(() => {
  cartStore.setState(cartStore.getInitialState(), true);
});

describe('the cart (Zustand)', () => {
  it('counts two of the same item as two', () => {
    cartStore.getState().addItem('fuel-cell');
    cartStore.getState().addItem('fuel-cell');

    assert.equal(selectItemCount(cartStore.getState()), 2);
  });

  it('adds up the total from the lines', () => {
    cartStore.getState().addItem('fuel-cell');
    cartStore.getState().addItem('antenna');

    assert.equal(selectTotalCents(cartStore.getState()), 6500);
  });

  it('moves a saved item out of the cart, it does not copy it', () => {
    cartStore.getState().addItem('fuel-cell');
    cartStore.getState().addItem('antenna');

    cartStore.getState().saveForLater('fuel-cell');

    assert.deepEqual(cartStore.getState().savedForLater, ['fuel-cell']);
    assert.equal(selectItemCount(cartStore.getState()), 1);
  });

  it('starts every test from an empty cart', () => {
    assert.equal(selectItemCount(cartStore.getState()), 0);
  });
});
