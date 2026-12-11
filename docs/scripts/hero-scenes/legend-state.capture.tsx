import { it } from 'vitest';
import { computed, observable } from '@legendapp/state';
import { useSelector } from '@legendapp/state/react';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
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

/** The shop in Legend-State: the cart observable, and the total computed from it. */
function createShop() {
  const cart$ = observable({ items: [] as CartLine[], coupon: null as string | null });
  const total$ = computed(() => totalOf(cart$.items.get(), cart$.coupon.get()));

  function AddButton() {
    return (
      <button data-shop="add" onClick={() => cart$.items.push({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = cart$.items.peek().length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useSelector(() => cart$.items.get().length);
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    return <CouponFields onApply={(code) => cart$.coupon.set(code)} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(useSelector(total$))}</span>;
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

  const stopCart = reportLegendObservable(cart$, { identify: 'Cart' });
  const stopTotal = reportLegendObservable(total$, { identify: 'Total' });
  return {
    Shop,
    stop() {
      stopCart();
      stopTotal();
    },
  };
}

it('captures what the server shows of the shop in Legend-State', () =>
  captureScenes({
    library: 'legend-state',
    packages: ['@legendapp/state', 'react'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      return {
        Shop: shop.Shop,
        stop() {
          shop.stop();
          rocketStateMcp.disable();
        },
      };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) => events.find((event) => event.type === 'legend/Total') ?? events[0],
  }));
