// wishlist-valtio-fixed.mjs: a wishlist in Valtio, reported to the Rocket State MCP session, with the write to seen made one the library watches.
import { proxy } from 'valtio';
import { proxySet } from 'valtio/utils';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const wishlist = proxy({
  items: /** @type {string[]} */ ([]),
  seen: proxySet(),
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

// What the driver calls, one entry per user action.
export const userActions = {
  peekSeen: () => [...wishlist.seen], // for the capture: what the app really holds
  add: (id) => wishlist.items.push(id),
  remove: (id) => {
    wishlist.items = wishlist.items.filter((item) => item !== id);
  },
  markSeen: (id) => wishlist.seen.add(id), // a plain write: Valtio does not announce it
};
