// #region file
// checkout.test.mjs: run with `node --test`. The test decides the order the answers arrive in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createCheckout } from './checkout.mjs';

// A promise the test settles by hand, so no timer and no machine speed is involved.
function deferred() {
  /** @type {(value: unknown) => void} */
  let resolve = () => {};
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}
const flush = () => new Promise((done) => setImmediate(done));

test('an answer for fewer items does not replace the shipping of the current cart', async () => {
  // #region test
  const answers = { 1: deferred(), 2: deferred() }; // a promise the test settles by hand
  const { cart, ui } = createCheckout({ fetchShippingQuote: (count) => answers[count].promise });

  cart.getState().add('fuel-cell');
  cart.getState().add('antenna');
  answers[2].resolve({ count: 2, cost: 9 }); // the newest request answers first
  await flush();
  answers[1].resolve({ count: 1, cost: 5 }); // the older one answers last
  await flush();

  assert.equal(ui.getState().shipping.count, cart.getState().items.length);
  // #endregion test
});
// #endregion file
