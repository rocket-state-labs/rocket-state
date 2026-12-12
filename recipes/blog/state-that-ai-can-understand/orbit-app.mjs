// #region file
// orbit-app.mjs: a cart that stays in Valtio, and a new "Saved for later" feature written as pods.
import { proxy } from 'valtio/vanilla';
import { origin, pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

/** @typedef {{ id: string, price: number }} Item */
/** A list of items, empty to start with. */
const noItems = () => /** @type {Item[]} */ ([]);

// #region essential
export const cart = proxy({ items: noItems(), total: 0 }); // the existing Valtio store
reportValtioProxy(cart, { identify: 'Cart' }); // the one line added to it

export const saved$ = pod({ items: noItems() }, { identify: 'Saved' }); // the new feature
const savedTotal$ = pod(() => saved$.items.get().reduce((sum, item) => sum + item.price, 0), {
  identify: 'Saved total',
});
satellite(() => console.log(`screen: Saved for later (${savedTotal$.get()})`), {
  identify: 'Saved badge',
});

export function saveForLater(item) {
  cart.items.splice(
    cart.items.findIndex((entry) => entry.id === item.id),
    1,
  );
  cart.total -= item.price;
  saved$.items.push(item, origin('SaveForLaterButton'));
}
// #endregion essential

export function addToCart(item) {
  cart.items.push(item);
  cart.total += item.price;
}
// #endregion file
