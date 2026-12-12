// cart.spec.tsx: the regression tests. Each clicks in a rendered page and reads what a user reads.
//   node --import ../node-jsx.mjs --test cart.spec.tsx
import '../dom.mjs';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useCart } from './cart.ts';
import { Shop } from './Shop.tsx';

function typeInto(field: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setValue?.call(field, text);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

async function openShop() {
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Shop />));
  return root;
}

const read = (name: string) => document.querySelector(`[data-shop="${name}"]`)!.textContent;
const click = (name: string) =>
  (document.querySelector(`[data-shop="${name}"]`) as HTMLElement).click();

describe('the Orbit Supply cart', () => {
  beforeEach(() => {
    useCart.setState(useCart.getInitialState(), true);
  });

  it('shows 1 on the badge after "Add to cart" is clicked once', async () => {
    const root = await openShop();
    assert.equal(read('badge'), '0');
    await act(async () => click('add'));
    assert.equal(read('badge'), '1');
    await act(async () => root.unmount());
  });

  it('takes 10% off the total when ORBIT10 is applied', async () => {
    const root = await openShop();
    await act(async () => click('add'));
    assert.equal(read('total'), '$40.00');
    await act(async () =>
      typeInto(document.querySelector('[data-shop="coupon"]') as HTMLInputElement, 'ORBIT10'),
    );
    await act(async () => click('apply'));
    assert.equal(read('total'), '$36.00');
    await act(async () => root.unmount());
  });
});
