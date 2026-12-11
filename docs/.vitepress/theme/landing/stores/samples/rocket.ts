// #region snippet
import { origin, pod } from 'rocket-state';

export const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' });

export function addToCart(item: string) {
  cart$.items.push(item, origin('AddButton'));
}
// #endregion snippet
