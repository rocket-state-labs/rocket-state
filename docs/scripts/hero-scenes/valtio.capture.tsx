import { it } from 'vitest';
import { proxy, useSnapshot } from 'valtio';
import { devtools } from 'valtio/utils';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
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

/** The shop's cart as a Valtio proxy, with the total as a getter, and the actions that write it. */
function createShop() {
  const cart = proxy({
    items: [] as CartLine[],
    coupon: null as string | null,
    get total() {
      return totalOf(this.items, this.coupon);
    },
  });
  const addItem = (line: CartLine) => cart.items.push(line);
  const applyCoupon = (code: string) => (cart.coupon = code);

  function AddButton() {
    return (
      <button data-shop="add" onClick={() => addItem({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = cart.items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useSnapshot(cart).items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    return <CouponFields onApply={applyCoupon} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(useSnapshot(cart).total)}</span>;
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

  return { cart, Shop };
}

it('captures what the server shows of the shop in Valtio', () =>
  captureScenes({
    library: 'valtio',
    packages: ['valtio', 'react'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      const stopDevtools = devtools(shop.cart, { name: 'Orbit Supply', enabled: true });
      const stopReporting = reportValtioProxy(shop.cart, { identify: 'Cart' });
      return {
        Shop: shop.Shop,
        stop() {
          stopReporting();
          stopDevtools?.();
          rocketStateMcp.disable();
        },
      };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) => events[0],
  }));
