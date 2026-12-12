// #region file
// cart-app-fixed.mjs: a small cart, a "screen" that shows its badge, and a user who clicks once.
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

// The server's answer to "what is in this person's saved cart?" takes a while.
const fetchSavedCart = () => new Promise((resolve) => setTimeout(() => resolve([]), 1500));

export const cart = createStore()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      loaded: false,
      // #region writers
      add: (item) =>
        set(
          (cart) => ({ items: cart.items.includes(item) ? cart.items : [...cart.items, item] }),
          false,
          'cart/add',
        ),
      checkStock: (inStock) =>
        set(
          (cart) => ({ items: cart.items.filter((item) => inStock.includes(item)) }),
          false,
          'cart/stockChecked',
        ),
      loadSavedCart: async () => {
        const saved = await fetchSavedCart();
        // #region fix
        set((cart) => ({ items: [...saved, ...cart.items], loaded: true }), false, 'cart/loaded');
        // #endregion fix
      },
      // #endregion writers
    })),
  ),
);

// The screen: a badge that shows the number of items.
const badge = () => `Cart (${cart.getState().items.length})`;
cart.subscribe(() => console.log(`screen: ${badge()}`));
console.log(`screen: ${badge()}`);

// The page opens and asks for the saved cart, the stock is checked, and the user clicks once.
cart.getState().loadSavedCart();
setTimeout(() => cart.getState().add('fuel-cell'), 500);
setTimeout(() => cart.getState().checkStock(['fuel-cell', 'antenna']), 1000);
// #endregion file
