// no-event.mjs: the two cases where a Zustand store reports no event, or no name. A write that
// changes the state in place and returns it, and stores handed over with reportZustandStore().
import { create } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore, zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

/** @type {import('zustand').StateCreator<{ items: string[], add: (item: string) => void, pushInPlace: (item: string) => void }, [['zustand/devtools', never]]>} */
const cartState = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
  // #region inPlace
  pushInPlace: (item) =>
    set(
      (cart) => {
        cart.items.push(item);
        return cart;
      },
      false,
      'cart/pushInPlace',
    ),
  // #endregion inPlace
});

export const cart = create()(devtools(zustandReporter({ identify: 'Cart' })(cartState)));

// Stores reported without the middleware: a hook store and a vanilla store
export const hookStore = create(() => ({ cartOpen: false }));
export const vanillaStore = createStore(() => ({ coupon: /** @type {string | null} */ (null) }));
reportZustandStore(hookStore, { identify: 'HookUi' });
reportZustandStore(vanillaStore, { identify: 'VanillaShop' });
