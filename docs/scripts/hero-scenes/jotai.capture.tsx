import { it } from 'vitest';
import { atom, createStore, Provider, useAtomValue, useSetAtom } from 'jotai';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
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

/** The shop in atoms: the cart, the total derived from it, and the two writes the page makes. */
function createShop() {
  const store = createStore();
  const cartAtom = atom({ items: [] as CartLine[], coupon: null as string | null });
  const totalAtom = atom((get) => totalOf(get(cartAtom).items, get(cartAtom).coupon));
  const addToCartAtom = atom(null, (get, set, line: CartLine) =>
    set(cartAtom, { ...get(cartAtom), items: [...get(cartAtom).items, line] }),
  );
  const applyCouponAtom = atom(null, (get, set, code: string) =>
    set(cartAtom, { ...get(cartAtom), coupon: code }),
  );

  function AddButton() {
    const addToCart = useSetAtom(addToCartAtom);
    return (
      <button data-shop="add" onClick={() => addToCart({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = store.get(cartAtom).items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useAtomValue(cartAtom).items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    const applyCoupon = useSetAtom(applyCouponAtom);
    return <CouponFields onApply={applyCoupon} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(useAtomValue(totalAtom))}</span>;
  }

  function Shop({ badge, hasCouponForm }: ShopProps) {
    return (
      <Provider store={store}>
        <ShopPage
          addButton={<AddButton />}
          badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
          couponForm={hasCouponForm ? <CouponForm /> : null}
          total={<Total />}
        />
      </Provider>
    );
  }

  const stopReporting = reportJotaiAtoms(
    store,
    { Cart: cartAtom, Total: totalAtom },
    { actions: { addToCart: addToCartAtom, applyCoupon: applyCouponAtom } },
  );
  return { Shop, stop: stopReporting };
}

it('captures what the server shows of the shop in Jotai', () =>
  captureScenes({
    library: 'jotai',
    packages: ['jotai', 'react'],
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
    eventToRead: (events) => events.find((event) => event.type === 'jotai/Total') ?? events[0],
  }));
