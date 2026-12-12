// coupon.test.jsx: the coupon box keeps what the shopper typed when an item is added.
// Run against a file with:  CHECKOUT=./CheckoutFixed.jsx npx tsx coupon.test.jsx
// No session is on, so the labelled hooks send nothing: they are React's hooks here.
import './page.mjs';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const { Checkout } = await import(process.env.CHECKOUT ?? './Checkout.jsx');
const container = /** @type {HTMLElement} */ (document.getElementById('root'));
let root;

afterEach(async () => {
  await act(async () => root.unmount());
});

const button = (text) =>
  /** @type {HTMLButtonElement} */ (
    [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)
  );
const click = (text) =>
  act(async () => button(text).dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
const box = () => /** @type {HTMLInputElement} */ (container.querySelector('input'));
const lines = () => [...container.querySelectorAll('p')].map((paragraph) => paragraph.textContent);

async function typeIntoBox(value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(box(), value);
    box().dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

// #region test
test('the coupon box keeps what was typed when an item is added', async () => {
  root = createRoot(container);
  await act(async () => root.render(<Checkout />));
  await click('Add fuel-cell');
  await typeIntoBox('ORBIT10');
  await click('Add antenna');
  assert.equal(box().value, 'ORBIT10');
});
// #endregion test

test('applying ORBIT10 takes 10 percent off the total', async () => {
  root = createRoot(container);
  await act(async () => root.render(<Checkout />));
  await click('Add fuel-cell');
  await typeIntoBox('ORBIT10');
  await click('Add antenna');
  await click('Apply');
  assert.deepEqual(lines(), ['Coupon: ORBIT10', 'Total $54']);
});
