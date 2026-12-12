// wishlist-jotai.mjs: a wishlist in Jotai, reported to the Rocket State MCP session.
import { atom, createStore } from 'jotai';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const itemsAtom = atom(/** @type {string[]} */ ([]));
export const countAtom = atom((get) => get(itemsAtom).length);
export const seenAtom = atom(/** @type {Set<string>} */ (new Set())); // changed in place below: the write that makes no event

export const addAtom = atom(null, (get, set, /** @type {string} */ id) => {
  set(itemsAtom, [...get(itemsAtom), id]);
});
export const removeAtom = atom(null, (get, set, /** @type {string} */ id) => {
  set(
    itemsAtom,
    get(itemsAtom).filter((item) => item !== id),
  );
});

export const store = createStore();

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
  // #region report
  reportJotaiAtoms(
    store,
    { Wishlist: itemsAtom, WishlistCount: countAtom, Seen: seenAtom },
    { actions: { Add: addAtom, Remove: removeAtom } },
  );
  // #endregion report
}

// What the driver calls, one entry per user action.
export const userActions = {
  peekSeen: () => [...store.get(seenAtom)], // for the capture: what the app really holds
  add: (id) => store.set(addAtom, id),
  remove: (id) => store.set(removeAtom, id),
  markSeen: (id) => store.get(seenAtom).add(id), // a plain write: the store is not told
};
