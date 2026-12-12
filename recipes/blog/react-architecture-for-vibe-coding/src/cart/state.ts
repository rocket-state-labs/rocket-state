// cart/state.ts: client state. Only the app knows what is in the cart, so only this module writes it.
import { origin, pod } from 'rocket-state';

export interface CartLine {
  productId: string;
  quantity: number;
}

// #region owner
// Private: the one writable pod. The label is the name an agent and DevTools show for it.
const cartState$ = pod<{ lines: CartLine[] }>({ lines: [] }, { identify: 'Cart' });

// Public: everyone may read and subscribe. The write methods do not exist on this view.
export const cart$ = cartState$.readonly();

// Derived from this feature's own state, so it lives here.
export const itemCount$ = pod(
  () => cart$.lines.get().reduce((count, line) => count + line.quantity, 0),
  { identify: 'Item count' },
);

// The actions are the only way in. Each names itself as the origin of its write.
export function addToCart(productId: string): void {
  const lines = cartState$.lines.peek();
  const position = lines.findIndex((line) => line.productId === productId);
  const writtenBy = origin('cart/addToCart');
  if (position === -1) {
    cartState$.lines.push({ productId, quantity: 1 }, writtenBy);
    return;
  }
  cartState$.lines[position].quantity.set(lines[position].quantity + 1, writtenBy);
}
// #endregion owner

export function setQuantity(productId: string, quantity: number): void {
  const writtenBy = origin('cart/setQuantity');
  if (quantity <= 0) {
    cartState$.lines.remove((line) => line.productId === productId, writtenBy);
    return;
  }
  const position = cartState$.lines.peek().findIndex((line) => line.productId === productId);
  if (position === -1) return;
  cartState$.lines[position].quantity.set(quantity, writtenBy);
}

export function clearCart(): void {
  cartState$.reset(origin('cart/clearCart'));
}
