// drawer.spec.ts: the test of the bug, written from the symptom: an item added from the page must
// be in the drawer. Run it with Node's test runner and a TypeScript loader:
//   node --import tsx --test drawer.spec.ts                      (the page with two stores)
//   PROVIDER=one-store node --import tsx --test drawer.spec.ts   (the page with the fix)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CartParts } from './App.tsx';
import { mountApp } from './mount.tsx';
import { useCart } from './stores.ts';

const parts: CartParts = await import(
  process.env.PROVIDER === 'one-store' ? './provider-one-store.tsx' : './provider-two-stores.tsx'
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
