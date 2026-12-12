// #region file
// shop-pods.mjs: the same two domains on Rocket State's own engine. The product on the page is a
// computed pod of the catalog, the page is a satellite, and each write names its origin.
import { origin, pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

const products = { 'fuel-cell': { name: 'Fuel cell' }, antenna: { name: 'Antenna' } };

// Nothing is selected or inspected yet
const noProduct = /** @type {string | null} */ (null);
const noLine = /** @type {number | null} */ (null);
const noItems = /** @type {string[]} */ ([]);

export const catalog$ = pod({ selectedProductId: noProduct }, { identify: 'Catalog' });
export const cart$ = pod({ items: noItems, inspectedLine: noLine }, { identify: 'Cart' });
const shown$ = pod(
  () => products[catalog$.selectedProductId.get() ?? '']?.name ?? 'Product not found',
  {
    identify: 'Shown product',
  },
);
satellite(() => console.log(`product page: ${shown$.get()}`), { identify: 'Product page' });

// The same three actions of the shopper, each naming where it came from.
export const clicks = [
  () => catalog$.selectedProductId.set('fuel-cell', origin('ProductList')),
  () => cart$.items.push('fuel-cell', origin('AddButton')),
  () => cart$.inspectedLine.set(0, origin('LineRow')),
];
// #endregion file
