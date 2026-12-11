import React, { createContext, useContext, useState } from 'react';
import { it } from 'vitest';
import { rocketStateMcp } from 'rocket-state/adapters';
import { useMemo, useReducer } from 'rocket-state/adapters/react';
import {
  captureScenes,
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
}

type CartAction = { type: 'addItem'; line: CartLine } | { type: 'applyCoupon'; code: string };

function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'addItem':
      return { ...cart, items: [...cart.items, action.line] };
    case 'applyCoupon':
      return { ...cart, coupon: action.code };
  }
}

const EMPTY_CART: Cart = { items: [], coupon: null };

/** The cart in React's own hooks, reported by the adapter's drop-ins, and shared by context. */
const CartContext = createContext<{
  cart: Cart;
  total: number;
  dispatch: (action: CartAction) => void;
}>({ cart: EMPTY_CART, total: 0, dispatch: () => {} });

function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, dispatch] = useReducer(cartReducer, EMPTY_CART, { identify: 'Cart' });
  const total = useMemo(() => totalOf(cart.items, cart.coupon), [cart], { identify: 'Total' });
  return <CartContext.Provider value={{ cart, total, dispatch }}>{children}</CartContext.Provider>;
}

function AddButton() {
  const { dispatch } = useContext(CartContext);
  return (
    <button
      data-shop="add"
      onClick={() => dispatch({ type: 'addItem', line: { ...FUEL_CELL, qty: 1 } })}
    >
      Add to cart
    </button>
  );
}

function CartBadgeReadOnce() {
  const { cart } = useContext(CartContext);
  const [count] = useState(cart.items.length);
  return <b data-shop="badge">{count}</b>;
}

function CartBadge() {
  const { cart } = useContext(CartContext);
  const count = cart.items.length;
  return <b data-shop="badge">{count}</b>;
}

// (Its own form, not the shared one: the adapter names the component that made the element
// whose handler dispatched, and that is this one)
function CouponForm() {
  const { dispatch } = useContext(CartContext);
  const [code, setCode] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        dispatch({ type: 'applyCoupon', code });
      }}
    >
      <input data-shop="coupon" value={code} onChange={(event) => setCode(event.target.value)} />
      <button type="submit" data-shop="apply">
        Apply
      </button>
    </form>
  );
}

function Total() {
  const { total } = useContext(CartContext);
  return <span data-shop="total">{formatMoney(total)}</span>;
}

function Shop({ badge, hasCouponForm }: ShopProps) {
  return (
    <CartProvider>
      <ShopPage
        addButton={<AddButton />}
        badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
        couponForm={hasCouponForm ? <CouponForm /> : null}
        total={<Total />}
      />
    </CartProvider>
  );
}

it("captures what the server shows of the shop in React's hooks", () =>
  captureScenes({
    library: 'react',
    packages: ['react', 'react-dom'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      return { Shop, stop: () => rocketStateMcp.disable() };
    },
    readPaths: { triage: 'Cart.items', feature: 'Cart.coupon' },
    eventToRead: (events) => events.find((event) => event.type === 'useMemo/Total') ?? events[0],
  }));
