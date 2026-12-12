// search.spec.jsx: the tests we wrote for Orbit Supply, run against whichever faults FAULTS names,
// with Node's own test runner:
//   FAULTS=lateAnswer node --import ./node-jsx.mjs --test search.spec.jsx
import './dom.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createShop } from './app.jsx';
import { outline, type } from './page.mjs';

const faults = new Set((process.env.FAULTS ?? '').split(',').filter(Boolean));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
function button(name) {
  const found = [...document.querySelectorAll('button')].find((each) => each.textContent === name);
  if (found === undefined) throw new Error(`The page has no button "${name}"`);
  return found;
}
const items = () => [...document.querySelectorAll('li')].map((each) => each.textContent);

// A fresh page for every test, removed afterwards even when the test fails
async function withShop(run) {
  const { Shop } = createShop(faults);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<Shop />));
  try {
    await run();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
}

test('typing "roc" lists the parts that match it', () =>
  withShop(async () => {
    await act(async () => type(document.querySelector('input'), 'roc'));
    await act(async () => wait(300));
    assert.deepEqual(items(), ['rocket', 'rocket nozzle']);
  }));

test('typing "ro" and then "roc" lists the parts that match "roc", whichever answer arrives last', () =>
  withShop(async () => {
    const input = document.querySelector('input');
    await act(async () => type(input, 'ro'));
    await wait(50);
    await act(async () => type(input, 'roc'));
    await act(async () => wait(700));
    assert.deepEqual(items(), ['rocket', 'rocket nozzle']);
  }));

test('"Add one" shows quantity 2 in the cart line', () =>
  withShop(async () => {
    await act(async () => button('Add one').click());
    assert.match(outline(), /fuel-cell x2/);
  }));

test('"Apply LAUNCH15" lowers the total to $34', () =>
  withShop(async () => {
    await act(async () => button('Apply LAUNCH15').click());
    assert.match(outline(), /Total: \$34/);
  }));

test('"Remove" empties the cart line', () =>
  withShop(async () => {
    await act(async () => button('Remove').click());
    assert.doesNotMatch(outline(), /fuel-cell/);
  }));
