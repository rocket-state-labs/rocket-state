// The shop's two tests, with Node's own runner:
//   node --import ./register.mjs --test --test-reporter=spec shop.spec.tsx
// SHOP=./Shop.before.tsx runs them against the shop as it was, before the fix.
import './domSetup.ts';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { cartStore } from './cartStore.ts';

const { App } = (await import(process.env.SHOP ?? './Shop.tsx')) as typeof import('./Shop.tsx');

describe('the shop, for a shopper who has not signed in', () => {
  let root: Root;
  let container: HTMLElement;

  beforeEach(async () => {
    cartStore.setState(cartStore.getInitialState(), true);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<App />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  const summary = () => container.querySelector('[data-testid=cart-summary]')?.textContent;

  it('starts with an empty cart and the Pay button switched off', () => {
    assert.equal(summary(), 'Items: 0, total $0');
    assert.equal(container.querySelector('button:disabled')?.textContent, 'Pay');
  });

  it('puts a fuel cell in the cart when the shopper clicks Add', async () => {
    const button = [...container.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('Fuel cell'),
    );
    assert.ok(button, 'the Fuel cell button is on the page');
    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    assert.equal(summary(), 'Items: 1, total $40');
  });
});
