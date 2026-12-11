import { makeAutoObservable } from 'mobx';
import { observer } from 'mobx-react-lite';
import { it } from 'vitest';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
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

/** The shop's cart as a MobX store: its data, its actions and the total it derives. */
class CartStore {
  items: CartLine[] = [];
  coupon: string | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  get total() {
    return totalOf(this.items, this.coupon);
  }

  addItem(line: CartLine) {
    this.items.push(line);
  }

  applyCoupon(code: string) {
    this.coupon = code;
  }
}

function createShop() {
  const cart = new CartStore();

  const AddButton = observer(function AddButton() {
    return (
      <button data-shop="add" onClick={() => cart.addItem({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  });

  function CartBadgeReadOnce() {
    return <b data-shop="badge">{cart.items.length}</b>;
  }

  const CartBadge = observer(function CartBadge() {
    return <b data-shop="badge">{cart.items.length}</b>;
  });

  const CouponForm = observer(function CouponForm() {
    return <CouponFields onApply={(code) => cart.applyCoupon(code)} />;
  });

  const Total = observer(function Total() {
    return <span data-shop="total">{formatMoney(cart.total)}</span>;
  });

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

it('captures what the server shows of the shop in MobX', () =>
  captureScenes({
    library: 'mobx',
    packages: ['mobx', 'mobx-react-lite', 'react'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      const stopReporting = reportMobxObservable(shop.cart, {
        identify: 'Cart',
        computeds: ['total'],
      });
      return {
        Shop: shop.Shop,
        stop() {
          stopReporting();
          rocketStateMcp.disable();
        },
      };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) => events[0],
  }));
