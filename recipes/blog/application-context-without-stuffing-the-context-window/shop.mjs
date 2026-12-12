// shop.mjs: Orbit Supply, synthetic data only: a catalog of 400 products, a cart, 60 past orders,
// a user, and a Clock store that ticks every 50 ms (the kind of store that makes an event stream
// noisy).
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

const parts = [
  'fuel cell',
  'antenna',
  'thruster',
  'gyroscope',
  'solar panel',
  'heat shield',
  'valve',
  'battery',
];
export const products = Array.from({ length: 400 }, (_, index) => {
  const number = String(index).padStart(4, '0');
  const part = parts[index % parts.length];
  return {
    id: `sku-${number}`,
    name: `${part} mk ${Math.floor(index / parts.length) + 1}`,
    description: `A ${part} for small orbital craft, model ${number}. Tested in vacuum, shipped in a foam-lined crate with a printed manual.`,
    price: 20 + (index % 17) * 5,
    stock: 3 + (index % 11),
    tags: [part.split(' ')[0], index % 2 === 0 ? 'new' : 'stock'],
    specs: { massKg: 1 + (index % 7), powerW: 10 * (1 + (index % 9)), warrantyMonths: 12 },
  };
});
export const orders = Array.from({ length: 60 }, (_, index) => ({
  id: `order-${1000 + index}`,
  placedOn: `2026-11-${String((index % 28) + 1).padStart(2, '0')}`,
  status: index % 5 === 0 ? 'open' : 'shipped',
  lines: [0, 1, 2].map((offset) => ({
    sku: products[(index * 3 + offset) % 400].id,
    qty: 1 + (offset % 2),
    unitPrice: 25,
  })),
  total: 100 + index,
}));

/** @typedef {{ items: Array<{ sku: string, qty: number }>, total: number }} Cart */
/** @typedef {{ products: typeof products, orders: typeof orders, user: { name: string, email: string, accessToken: string }, cart: Cart, add: (sku: string) => void }} Shop */

/** @param {{ port?: number, except?: string[] }} options */
export function startShop(options = {}) {
  // #region shop
  if (process.env.NODE_ENV !== 'production') {
    rocketStateMcp.enable({ name: 'Orbit Supply', ...options });
  }

  const shop = createStore()(
    devtools(
      zustandReporter({ identify: 'Shop' })(
        /** @returns {Shop} */
        (set) => ({
          products,
          orders,
          user: { name: 'Ada', email: 'ada@example.com', accessToken: 'synthetic-token-not-real' },
          cart: { items: [], total: 0 },
          add: (sku) =>
            set(
              (state) => {
                const price = state.products.find((product) => product.id === sku)?.price ?? 0;
                return {
                  cart: {
                    items: [...state.cart.items, { sku, qty: 1 }],
                    total: state.cart.total + price,
                  },
                };
              },
              false,
              'cart/added',
            ),
        }),
      ),
    ),
  );

  const clock = createStore()(
    zustandReporter({ identify: 'Clock' })(() => ({ tick: 0, pointer: { x: 0, y: 0 } })),
  );
  let tick = 0;
  const timer = setInterval(() => {
    tick += 1;
    clock.setState({ tick, pointer: { x: (tick * 7) % 800, y: (tick * 3) % 600 } });
  }, 50);
  // #endregion shop
  return {
    shop,
    clock,
    stop() {
      clearInterval(timer);
      rocketStateMcp.disable();
    },
    /** The whole state as plain data, what a dump of the stores would be. */
    data() {
      const { products, orders, user, cart } = shop.getState();
      return { Shop: { products, orders, user, cart }, Clock: clock.getState() };
    },
  };
}
