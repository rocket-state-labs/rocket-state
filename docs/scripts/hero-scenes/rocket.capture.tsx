import React from 'react';
import { it } from 'vitest';
import { origin, pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { usePodValue } from 'rocket-state/react';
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

/** The shop in pods: the cart, the reaction that saves it, and the total derived from it. */
function createShop() {
  const cart$ = pod(
    { items: [] as CartLine[], coupon: null as string | null },
    { identify: 'Cart' },
  );
  const savedCarts: CartLine[][] = [];
  const [stopSavingCart] = satellite(
    () => {
      savedCarts.push(cart$.items.get());
    },
    { identify: 'SaveCart' },
  );
  const total$ = pod(() => totalOf(cart$.items.get(), cart$.coupon.get()), { identify: 'Total' });
  // The cart the visitor left last time (none here), restored as the shop starts
  cart$.set({ items: [], coupon: null }, origin('Boot'));

  function AddButton() {
    return (
      <button
        data-shop="add"
        onClick={() => cart$.items.push({ ...FUEL_CELL, qty: 1 }, origin('AddButton'))}
      >
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = cart$.items.peek().length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = usePodValue(() => cart$.items.get().length);
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    return <CouponFields onApply={(code) => cart$.coupon.set(code, origin('CouponForm'))} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(usePodValue(total$))}</span>;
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

  return { Shop, stop: stopSavingCart };
}

it('captures what the server shows of the shop in Rocket State', () =>
  captureScenes({
    library: 'rocket',
    packages: ['react'],
    start(port) {
      rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: { port } });
      const shop = createShop();
      return {
        Shop: shop.Shop,
        stop() {
          shop.stop();
          rocketStateReduxDevTools.disable();
        },
      };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) =>
      events.find((event) => event.type === 'computedPod/Total') ?? events[0],
  }));
