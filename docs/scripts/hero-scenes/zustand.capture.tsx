import { it } from 'vitest';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import {
  captureScenes,
  CouponFields,
  formatMoney,
  FUEL_CELL,
  ShopPage,
  totalOf,
  type CartLine,
  type ShopProps,
} from './harness';

interface Cart {
  items: CartLine[];
  coupon: string | null;
  addItem: (line: CartLine) => void;
  applyCoupon: (code: string) => void;
}

/** The shop in one Zustand store, connected to Redux DevTools and reported as `Cart`. */
function createShop() {
  const useCart = create<Cart>()(
    devtools(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        coupon: null,
        addItem: (line) => set((cart) => ({ items: [...cart.items, line] }), false, 'addItem'),
        applyCoupon: (code) => set({ coupon: code }, false, 'applyCoupon'),
      })),
      { name: 'Orbit Supply' },
    ),
  );

  function AddButton() {
    const addItem = useCart((state) => state.addItem);
    return (
      <button data-shop="add" onClick={() => addItem({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = useCart.getState().items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useCart((state) => state.items.length);
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    const applyCoupon = useCart((state) => state.applyCoupon);
    return <CouponFields onApply={applyCoupon} />;
  }

  function Total() {
    const total = useCart((state) => totalOf(state.items, state.coupon));
    return <span data-shop="total">{formatMoney(total)}</span>;
  }

  function Shop({ badge, hasCouponForm }: ShopProps) {
    return (
      <ShopPage
        addButton={<AddButton />}
        badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
        couponForm={hasCouponForm ? <CouponForm /> : null}
        total={<Total />}
      />
    );
  }

  return { Shop };
}

it('captures what the server shows of the shop in Zustand', () =>
  captureScenes({
    library: 'zustand',
    packages: ['zustand', 'react'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      return { Shop: shop.Shop, stop: () => rocketStateMcp.disable() };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) => events[0],
  }));
