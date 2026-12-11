import { it, vi } from 'vitest';
import { useMemo } from 'react';
import { atom, RecoilRoot, selector, useRecoilValue, useSetRecoilState } from 'recoil';
import { rocketStateMcp } from 'rocket-state/adapters';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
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

// Recoil does not run on React 19, the React the repository installs: the shop, the harness's
// page and the adapter run on the React 18 installed beside it, as the adapter's tests do
const reactOn18 = await vi.hoisted(async () => {
  const { createRequire } = await import('node:module');
  const requireHere = createRequire(import.meta.url);
  const { loadRecoilOnReact18 } = await import('../../../tests/adapters.recoil.react18');
  const loaded = await loadRecoilOnReact18();
  return {
    ...loaded,
    jsxRuntime: requireHere('react-18/jsx-runtime') as object,
    jsxDevRuntime: requireHere('react-18/jsx-dev-runtime') as object,
  };
});
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('react/jsx-runtime', () => reactOn18.jsxRuntime);
vi.mock('react/jsx-dev-runtime', () => reactOn18.jsxDevRuntime);
vi.mock('react-dom/client', () => ({ createRoot: reactOn18.createRoot }));
vi.mock('recoil', () => reactOn18.Recoil);

/** The shop in Recoil: the cart atom, and the total as a selector of it. */
const cartState = atom({
  key: 'cart',
  default: { items: [] as CartLine[], coupon: null as string | null },
});
const cartTotal = selector({
  key: 'cartTotal',
  get: ({ get }) => totalOf(get(cartState).items, get(cartState).coupon),
});

function AddButton() {
  const setCart = useSetRecoilState(cartState);
  const line = { ...FUEL_CELL, qty: 1 };
  const addToCart = () => setCart((cart) => ({ ...cart, items: [...cart.items, line] }));
  return (
    <button data-shop="add" onClick={addToCart}>
      Add to cart
    </button>
  );
}

function CartBadgeReadOnce() {
  const cart = useRecoilValue(cartState);
  const count = useMemo(() => cart.items.length, []);
  return <b data-shop="badge">{count}</b>;
}

function CartBadge() {
  const cart = useRecoilValue(cartState);
  const count = cart.items.length;
  return <b data-shop="badge">{count}</b>;
}

function CouponForm() {
  const setCart = useSetRecoilState(cartState);
  const applyCoupon = (code: string) => setCart((cart) => ({ ...cart, coupon: code }));
  return <CouponFields onApply={applyCoupon} />;
}

function Total() {
  return <span data-shop="total">{formatMoney(useRecoilValue(cartTotal))}</span>;
}

function Shop({ badge, hasCouponForm }: ShopProps) {
  return (
    <RecoilRoot>
      <ReportRecoilState selectors />
      <ShopPage
        addButton={<AddButton />}
        badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
        couponForm={hasCouponForm ? <CouponForm /> : null}
        total={<Total />}
      />
    </RecoilRoot>
  );
}

it('captures what the server shows of the shop in Recoil', () =>
  captureScenes({
    library: 'recoil',
    packages: ['recoil', 'react-18'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      return { Shop, stop: () => rocketStateMcp.disable() };
    },
    readPaths: { triage: 'cart.items', feature: 'cart.coupon' },
    eventToRead: (events) => events.find((event) => event.type === 'recoil/cartTotal') ?? events[0],
  }));
