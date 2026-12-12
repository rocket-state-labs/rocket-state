// wishlist-mobx-fixed.mjs: a wishlist in MobX, reported to the Rocket State MCP session, with the write to seen made one the library watches.
import { makeObservable, observable, action, computed } from 'mobx';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class Wishlist {
  /** @type {string[]} */
  items = [];
  seen = new Set();

  constructor() {
    makeObservable(this, {
      items: observable,
      seen: observable,
      count: computed,
      add: action,
      remove: action,
    });
  }

  get count() {
    return this.items.length;
  }

  add(id) {
    this.items.push(id);
  }

  remove(id) {
    this.items = this.items.filter((item) => item !== id);
  }

  markSeen(id) {
    this.seen.add(id); // a plain write: MobX does not watch this field
  }
}

export const wishlist = new Wishlist();

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
  reportMobxObservable(wishlist, { identify: 'Wishlist', computeds: ['count'] });
}

// What the driver calls, one entry per user action.
export const userActions = {
  peekSeen: () => [...wishlist.seen], // for the capture: what the app really holds
  add: (id) => wishlist.add(id),
  remove: (id) => wishlist.remove(id),
  markSeen: (id) => wishlist.markSeen(id),
};
