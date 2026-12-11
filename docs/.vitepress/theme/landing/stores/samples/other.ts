// #region snippet
import { reportStore } from 'rocket-state/adapters';

let items: string[] = [];
const listeners = new Set<() => void>();

export const cart = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => items,
  add(item: string) {
    items = [...items, item];
    listeners.forEach((listener) => listener());
  },
};

reportStore(cart.subscribe, cart.getSnapshot, { identify: 'Cart' });
// #endregion snippet
