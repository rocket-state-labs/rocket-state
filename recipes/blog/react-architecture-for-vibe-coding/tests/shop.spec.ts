// shop.test.ts: the vertical slice's actions and derived values, in Node, with no browser and no React.
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { restorePods } from 'rocket-state';
import { catalog$, parseProducts } from '../src/catalog/state.ts';
import { addToCart, cart$, clearCart, itemCount$, setQuantity } from '../src/cart/state.ts';
import { cartTotalInCents$ } from '../src/checkout/state.ts';
import { session$, signIn } from '../src/session/state.ts';

const products = [
  { id: 'fuel-cell', name: 'Fuel cell', priceInCents: 4000 },
  { id: 'antenna', name: 'Antenna', priceInCents: 1500 },
];

function answerWith(body: unknown, status = 200): void {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status });
}

// #region actions
afterEach(() => restorePods());

describe('addToCart()', () => {
  it('adds a line with quantity 1 for a new product', () => {
    addToCart('fuel-cell');
    assert.deepEqual(cart$.lines.get(), [{ productId: 'fuel-cell', quantity: 1 }]);
  });

  it('raises the quantity of a product that is already there, and adds no second line', () => {
    addToCart('fuel-cell');
    addToCart('fuel-cell');
    assert.deepEqual(cart$.lines.get(), [{ productId: 'fuel-cell', quantity: 2 }]);
  });

  it('starts every test from an empty cart', () => {
    assert.deepEqual(cart$.lines.get(), []);
  });
});
// #endregion actions

describe('setQuantity()', () => {
  it('removes the line at zero', () => {
    addToCart('antenna');
    setQuantity('antenna', 0);
    assert.deepEqual(cart$.lines.get(), []);
  });
});

describe('clearCart()', () => {
  it('puts the cart back to empty', () => {
    addToCart('antenna');
    clearCart();
    assert.equal(itemCount$.get(), 0);
  });
});

describe('the cart total', () => {
  it('follows both the cart and the catalog', async () => {
    answerWith(products);
    await catalog$.fetch();
    addToCart('fuel-cell');
    addToCart('fuel-cell');
    addToCart('antenna');
    assert.equal(itemCount$.get(), 3);
    assert.equal(cartTotalInCents$.get(), 9500);
  });

  // #region price
  it('follows a price that changes on the server, with nothing else to update', async () => {
    answerWith(products);
    await catalog$.fetch();
    addToCart('fuel-cell');
    assert.equal(cartTotalInCents$.get(), 4000);
    answerWith([{ ...products[0], priceInCents: 3500 }, products[1]]);
    await catalog$.refetch();
    assert.equal(cartTotalInCents$.get(), 3500);
  });
  // #endregion price

  it('counts a line as zero until the catalog has its product', () => {
    addToCart('fuel-cell');
    assert.equal(cartTotalInCents$.get(), 0);
  });
});

describe('the catalog', () => {
  it('keeps the error and no data when the server answers 503', async () => {
    answerWith({}, 503);
    await catalog$.fetch();
    assert.equal(catalog$.data.get(), undefined);
    assert.match(String(catalog$.error.get()), /answered 503/);
  });

  it('refuses a product with the wrong shape at the boundary', () => {
    assert.throws(
      () => parseProducts([{ id: 'x', name: 'X', priceInCents: '40' }]),
      /products\[0\]: unexpected shape/,
    );
  });
});

describe('who may write', () => {
  // #region readonly
  it('has no write methods on the cart view, at run time', () => {
    assert.equal((cart$ as unknown as { set?: unknown }).set, undefined);
    assert.throws(() => {
      (cart$ as unknown as { lines: unknown }).lines = [];
    }, /read-only/);
  });
  // #endregion readonly

  it('signs in through the action', () => {
    signIn('ada', 'secret-value');
    assert.equal(session$.user.get(), 'ada');
  });
});
