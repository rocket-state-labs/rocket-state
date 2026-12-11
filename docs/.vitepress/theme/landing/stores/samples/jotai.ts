// #region snippet
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);
export const addToCartAtom = atom(null, (get, set, item: string) => {
  set(cartAtom, [...get(cartAtom), item]);
});

reportJotaiAtoms(
  getDefaultStore(),
  { Cart: cartAtom },
  { actions: { AddToCart: addToCartAtom } },
);
// #endregion snippet
