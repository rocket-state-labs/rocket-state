// #region store
// cartStore.ts: the Orbit Supply cart (the fixed version)
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      coupon: null,
      totalCents: 0,
      add: (line) =>
        set(
          (cart) => {
            const items = [...cart.items, line];
            return { items, totalCents: priced(items, cart.coupon) };
          },
          false,
          'cart/add',
        ),
      applyCoupon: (code) =>
        set(
          (cart) => {
            if (code !== 'ORBIT10') return cart;
            const coupon = { code, percentOff: 10 };
            return { coupon, totalCents: priced(cart.items, coupon) };
          },
          false,
          'coupon/applied',
        ),
    })),
  ),
);
// #endregion store

export interface CartLine {
  id: string;
  name: string;
  priceCents: number;
}

export interface Coupon {
  code: string;
  percentOff: number;
}

interface Cart {
  items: CartLine[];
  coupon: Coupon | null;
  totalCents: number;
  add: (line: CartLine) => void;
  applyCoupon: (code: string) => void;
}

function sumCents(items: CartLine[]): number {
  return items.reduce((sum, line) => sum + line.priceCents, 0);
}

function priced(items: CartLine[], coupon: Coupon | null): number {
  const subtotal = sumCents(items);
  if (coupon === null) return subtotal;
  return Math.round((subtotal * (100 - coupon.percentOff)) / 100);
}
