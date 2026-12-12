// B. The same slice's reducer, run by a reducer pod. The count is a computed pod; the badge is a
// satellite (a function that re-runs when the pods it read change).
import { origin, pod, satellite } from 'rocket-state';
import { reducerPod } from 'rocket-state/reducer';
import { added, cartSlice, type CartItem } from './cartSlice.ts';

export const cart$ = reducerPod(cartSlice.reducer, cartSlice.getInitialState(), {
  identify: 'Cart',
});

// The derived count: a computed pod, with no input selectors.
export const itemCount$ = pod(() => cart$.items.get().length, { identify: 'Item count' });

export const badgeLog: number[] = [];
satellite(
  () => {
    badgeLog.push(itemCount$.get());
  },
  { identify: 'Cart badge' },
);

// What the Add button does: the slice's own action creator, and a name for where it came from.
export function addToCart(item: CartItem) {
  cart$.dispatch(() => added(item), origin('AddButton'));
}
