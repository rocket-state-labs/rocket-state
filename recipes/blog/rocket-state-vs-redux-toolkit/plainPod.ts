// E. Where a slice wants no actions: a plain pod, written by calls. The write names where it came from.
import { origin, pod } from 'rocket-state';
import type { CartItem } from './cartSlice.ts';

export const plainCart$ = pod({ items: [] as CartItem[], total: 0 }, { identify: 'PlainCart' });

export function addToPlainCart(item: CartItem) {
  plainCart$.items.push(item, origin('AddButton'));
  plainCart$.total.set(plainCart$.total.peek() + item.price, origin('AddButton'));
}
