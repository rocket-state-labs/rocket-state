// cart/state.ts: the one module that owns the cart. Everything else reads `cart$`
// and changes it through the functions at the bottom.
import { launchPods, origin, pod } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';
import { seedCatalog } from '../seed.ts';

export interface CartLine {
  sku: string;
  quantity: number;
}

export interface CartState {
  lines: CartLine[];
  savedForLater: string[];
  checkoutError: string | null;
}

// The price of one unit, from the synthetic catalog.
const priceOf = (sku: string): number =>
  seedCatalog.find((product) => product.sku === sku)?.unitPriceCents ?? 0;

// #region owner
// Private: only this file can write. The label is the name an agent reads.
const cartState$ = pod<CartState>(
  { lines: [], savedForLater: [], checkoutError: null },
  { identify: 'Cart' },
);

// Public: everyone can read and subscribe, nobody can write.
export const cart$ = cartState$.readonly();

// Derived values are computed pods, labelled too. Nothing stores a copy of them.
export const itemCount$ = pod(
  () => cartState$.lines.get().reduce((count, line) => count + line.quantity, 0),
  { identify: 'Cart item count' },
);
// #endregion owner

export const totalCents$ = pod(
  () => cartState$.lines.get().reduce((sum, line) => sum + priceOf(line.sku) * line.quantity, 0),
  { identify: 'Cart total' },
);

// The domain actions. Each names itself as the origin of what it writes.
export function addItem(sku: string): void {
  launchPods(() => {
    const index = cartState$.lines.peek().findIndex((line) => line.sku === sku);
    if (index === -1) cartState$.lines.push({ sku, quantity: 1 });
    else cartState$.lines[index].quantity.set((quantity) => quantity + 1);
    cartState$.checkoutError.set(null);
  }, origin('addItem'));
}

// #region action
// Moving a line out of the cart and into "saved for later" is one action: both writes or neither.
export function saveForLater(sku: string): void {
  launchPods(() => {
    cartState$.lines.remove((line) => line.sku === sku);
    cartState$.savedForLater.push(sku);
  }, origin('saveForLater'));
}
// #endregion action

// A hand-over to a payment page changes no state, so it is a broadcast; a refusal is both
// a written reason (visible in `get_state`) and an event of its own.
export function checkout(): boolean {
  if (cartState$.lines.peek().length === 0) {
    // #region refuse
    cartState$.checkoutError.set('The cart is empty', origin('checkout'));
    broadcast('checkout refused', { reason: 'empty cart' }, origin('checkout'));
    // #endregion refuse
    return false;
  }
  broadcast('checkout started', { totalCents: totalCents$.get() }, origin('checkout'));
  return true;
}
