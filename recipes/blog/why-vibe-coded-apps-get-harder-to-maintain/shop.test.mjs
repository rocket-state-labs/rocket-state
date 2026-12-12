// shop.test.mjs: what the checkout panel must show, whichever way the state is kept.
// Run against a version with: SHOP=./shop-after.mjs node --test shop.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createShop, totalShown } = await import(process.env.SHOP ?? './shop-after.mjs');

// Worked out on paper, apart from the code under test (prices in cents).
const HELMET = 3200;
const PATCH = 450;
const SHIPPING = 700;
const GIFT_WRAP = 350;

test('an empty cart costs nothing', () => {
  const shop = createShop();
  assert.equal(totalShown(shop), 0);
});

test('two items and shipping add up', () => {
  const shop = createShop();
  shop.cart.getState().add('helmet', HELMET);
  shop.cart.getState().add('patch', PATCH);
  assert.equal(totalShown(shop), HELMET + PATCH + SHIPPING);
});

test('gift wrap adds its fee once', () => {
  const shop = createShop();
  shop.cart.getState().add('helmet', HELMET);
  shop.cart.getState().add('patch', PATCH);
  shop.checkout.getState().setGiftWrap(true);
  assert.equal(totalShown(shop), HELMET + PATCH + SHIPPING + GIFT_WRAP);
});

test('gift wrap chosen first still counts when items are added after it', () => {
  const shop = createShop();
  shop.checkout.getState().setGiftWrap(true);
  shop.cart.getState().add('helmet', HELMET);
  assert.equal(totalShown(shop), HELMET + SHIPPING + GIFT_WRAP);
});

// #region quantity
test('changing a quantity changes the total', () => {
  const shop = createShop();
  shop.cart.getState().add('helmet', HELMET);
  shop.cart.getState().add('patch', PATCH);
  shop.checkout.getState().setGiftWrap(true);
  shop.cart.getState().setQuantity('helmet', 2);
  assert.equal(totalShown(shop), 2 * HELMET + PATCH + SHIPPING + GIFT_WRAP);
});
// #endregion quantity
