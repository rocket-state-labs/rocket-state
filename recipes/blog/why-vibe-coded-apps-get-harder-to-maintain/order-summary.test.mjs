// order-summary.test.mjs: the arithmetic alone, with no store and nothing to set up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderSummary } from './order-summary.mjs';

test('no items: no shipping, nothing to pay, even with gift wrap on', () => {
  assert.deepEqual(orderSummary([], true), { subtotal: 0, shipping: 0, wrapping: 0, total: 0 });
});

test('quantity multiplies the price', () => {
  const items = [{ id: 'helmet', price: 3200, quantity: 2 }];
  assert.equal(orderSummary(items, false).subtotal, 6400);
});

test('gift wrap is one fee for the order, not one per item', () => {
  const items = [{ id: 'patch', price: 450, quantity: 5 }];
  assert.equal(orderSummary(items, true).wrapping, 350);
});

test('the total is subtotal plus shipping plus wrapping', () => {
  const items = [{ id: 'helmet', price: 3200, quantity: 1 }];
  assert.deepEqual(orderSummary(items, true), {
    subtotal: 3200,
    shipping: 700,
    wrapping: 350,
    total: 4250,
  });
});
