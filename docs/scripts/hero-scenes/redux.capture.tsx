import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { Provider, useDispatch, useSelector, useStore } from 'react-redux';
import { it } from 'vitest';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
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

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as CartLine[], coupon: null as string | null },
  reducers: {
    itemAdded(state, action: PayloadAction<CartLine>) {
      state.items.push(action.payload);
    },
    couponApplied(state, action: PayloadAction<string>) {
      state.coupon = action.payload;
    },
  },
});

type ShopState = { cart: ReturnType<typeof cart.reducer> };
const selectTotal = (state: ShopState) => totalOf(state.cart.items, state.cart.coupon);

/** The shop in Redux Toolkit: one slice, a selector for the total, and the reporter last. */
function createShop() {
  const reporter = reduxReporter({ identify: 'Shop', selectors: { total: selectTotal } });
  const store = configureStore({
    reducer: { cart: cart.reducer },
    devTools: { name: 'Orbit Supply' },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });

  function AddButton() {
    const dispatch = useDispatch();
    return (
      <button
        data-shop="add"
        onClick={() => dispatch(cart.actions.itemAdded({ ...FUEL_CELL, qty: 1 }))}
      >
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const store = useStore<ShopState>();
    const count = store.getState().cart.items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useSelector((state: ShopState) => state.cart.items.length);
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    const dispatch = useDispatch();
    return <CouponFields onApply={(code) => dispatch(cart.actions.couponApplied(code))} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(useSelector(selectTotal))}</span>;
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

  return { Shop, stop: () => reporter.stopReporting() };
}

it('captures what the server shows of the shop in Redux Toolkit', () =>
  captureScenes({
    library: 'redux',
    packages: ['@reduxjs/toolkit', 'react-redux'],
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
    readPaths: { triage: 'Shop.cart.items', feature: 'Shop.cart.coupon' },
    eventToRead: (events) =>
      events.find((event) => event.type === 'redux/Shop selectors') ?? events[0],
  }));
