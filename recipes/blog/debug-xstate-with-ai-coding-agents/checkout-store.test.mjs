// checkout-store.test.mjs: the same expectation for the store. Send, then read the context.
//   node --test checkout-store.test.mjs                                       (the original store)
//   STORE=./checkout-store-fixed.mjs node --test checkout-store.test.mjs      (the fixed one)
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { checkoutStore } = await import(process.env.STORE ?? './checkout-store.mjs');

test('a payment in full, in cents, confirms the order', () => {
  checkoutStore.trigger.add({ item: 'fuel-cell', price: 40 });
  checkoutStore.trigger.checkout();
  checkoutStore.trigger.paymentSucceeded({ amountPaid: 4000 });
  assert.equal(checkoutStore.getSnapshot().context.orderStatus, 'confirmed');
});
