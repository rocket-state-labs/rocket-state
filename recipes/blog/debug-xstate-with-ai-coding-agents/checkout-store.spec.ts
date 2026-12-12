// checkout-store.spec.ts: the same expectation for the store. Send, then read the context.
//   node --import tsx --test checkout-store.spec.ts                                     (the original store)
//   STORE=./checkout-store-fixed.ts node --import tsx --test checkout-store.spec.ts     (the fixed one)
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { checkoutStore }: typeof import('./checkout-store.ts') = await import(
  process.env.STORE ?? './checkout-store.ts'
);

test('a payment in full, in cents, confirms the order', () => {
  checkoutStore.trigger.add({ item: 'fuel-cell', price: 40 });
  checkoutStore.trigger.checkout();
  checkoutStore.trigger.paymentSucceeded({ amountPaid: 4000 });
  assert.equal(checkoutStore.getSnapshot().context.orderStatus, 'confirmed');
});
