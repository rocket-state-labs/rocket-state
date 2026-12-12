// shop.mjs: turns the session on, renders a checkout into the page, and plays the shopper on it.
// After each step it prints what the page shows: the coupon box, then the coupon and total lines.
import { act, createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

export async function openShop(Checkout, { strict = false } = {}) {
  const container = /** @type {HTMLElement} */ (document.getElementById('root'));
  const root = createRoot(container);
  const checkout = createElement(Checkout);
  await act(async () => root.render(strict ? createElement(StrictMode, null, checkout) : checkout));

  const box = () => /** @type {HTMLInputElement} */ (container.querySelector('input'));
  const buttonCalled = (text) =>
    /** @type {HTMLButtonElement} */ (
      [...container.querySelectorAll('button')].find((button) => button.textContent === text)
    );
  const lines = () => [...container.querySelectorAll('p')].map((line) => line.textContent);
  const show = (step) =>
    console.log(
      `${step.padEnd(14)}box ${JSON.stringify(box().value).padEnd(10)}| ${lines().join(' | ')}`,
    );

  async function click(text) {
    const button = buttonCalled(text);
    await act(async () => button.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
  }

  show('page opens');
  return {
    async add(item) {
      await click(`Add ${item}`);
      show(`add ${item}`);
    },
    // Types into the box as a person does: the value changes, then an input event
    async type(text) {
      const valueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )?.set;
      await act(async () => {
        valueSetter?.call(box(), text);
        box().dispatchEvent(new window.Event('input', { bubbles: true }));
      });
      show(`type ${text}`);
    },
    async apply() {
      await click('Apply');
      show('click Apply');
    },
    async close() {
      await act(async () => root.unmount());
    },
  };
}
