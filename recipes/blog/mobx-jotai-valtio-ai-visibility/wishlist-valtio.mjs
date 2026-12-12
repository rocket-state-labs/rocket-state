// wishlist-valtio.mjs: a wishlist in Valtio, reported to the Rocket State MCP session.
import { proxy } from 'valtio';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

// #region proxy
export const wishlist = proxy({
  items: /** @type {string[]} */ ([]),
  seen: new Set(), // a Set of the language, changed in place below: the write that makes no event
  get count() {
    return this.items.length;
  },
});

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
  reportValtioProxy(wishlist, { identify: 'Wishlist' });
}
// #endregion proxy

// What the driver calls, one entry per user action.
export const userActions = {
  peekSeen: () => [...wishlist.seen], // for the capture: what the app really holds
  add: (id) => wishlist.items.push(id),
  remove: (id) => {
    wishlist.items = wishlist.items.filter((item) => item !== id);
  },
  markSeen: (id) => wishlist.seen.add(id), // a plain write: Valtio does not announce it
};
