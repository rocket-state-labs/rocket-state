// cart-buggy.ts: the cart with the bug the article finds. Shipping should be free from $50.
// Pods for the state, a computed pod for the total, a satellite that writes a third pod, and a
// label on each, so each is reported.
import { origin, pod, satellite } from 'rocket-state';

export interface Item {
  id: string;
  price: number;
}

// #region cart
export const cart$ = pod({ items: [] as Item[], coupon: '' }, { identify: 'Cart' });
export const total$ = pod(() => cart$.items.get().reduce((sum, item) => sum + item.price, 0), {
  identify: 'Total',
});
export const shipping$ = pod({ fee: 0 }, { identify: 'Shipping' });

satellite(
  () => {
    const total = total$.get();
    if (total === 0) return; // nothing to ship yet
    shipping$.fee.set(total > 50 ? 0 : 5); // the bug: free should start AT 50
  },
  { identify: 'Shipping fee' },
);
// #endregion cart

export function addToCart(item: Item): void {
  cart$.items.push(item, origin('AddButton'));
}

export function applyCoupon(code: string): void {
  cart$.coupon.set(code, origin('CouponField'));
}
