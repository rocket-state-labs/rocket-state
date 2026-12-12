// drawer.test.mjs: the test of the bug, written from the symptom: an item added from the page
// must be in the drawer. Run it with Node's test runner:
//   node --test drawer.test.mjs                    (the page with two stores)
//   PROVIDER=one-store node --test drawer.test.mjs (the page with the fix)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountApp } from './mount.mjs';
import { useCart } from './stores.mjs';

const parts = await import(
  process.env.PROVIDER === 'one-store' ? './provider-one-store.mjs' : './provider-two-stores.mjs'
);

// #region test
test('an item added from the page is in the drawer', async () => {
  const app = await mountApp(parts);
  await app.click('open-cart');
  await app.click('add-fuel-cell');

  assert.deepEqual(useCart.getState().items, ['fuel-cell'], 'the store holds the item');
  assert.equal(app.text('cart-badge'), '1');
  assert.match(app.text('cart-drawer') ?? '', /Cart \(1\)/);
  await app.close();
});
// #endregion test
