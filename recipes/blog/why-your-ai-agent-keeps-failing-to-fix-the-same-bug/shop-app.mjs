// shop-app.mjs: one small shop with a header badge that should show how many items are in the
// cart, and five bugs that can each leave it at 0 after "Add to cart". A bug is on while its name
// is in `faults`; removing the name is the patch for it.
import './dom-setup.mjs';
import { createElement, Fragment } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Provider, useDispatch, useSelector, useStore } from 'react-redux';
import { applyMiddleware, combineReducers, legacy_createStore as createStore } from 'redux';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

export const FAULTS = {
  noDispatch: 'the button handler is `() => add`, so nothing is dispatched',
  wrongType: 'the button dispatches "cart/add", the reducer handles "cart/added"',
  inPlace: 'the reducer pushes into the existing list and returns the same state',
  staleCount: 'the badge shows cart.count, a field the reducer never updates',
  noSubscribe: 'the badge reads store.getState() while rendering and never subscribes',
};

/** @typedef {{ items: string[], count?: number }} Cart */
/** @typedef {{ cart: Cart }} ShopState */

/** @param {Set<string>} faults */
function makeCartReducer(faults) {
  /** @type {Cart} */
  const initial = faults.has('staleCount') ? { items: [], count: 0 } : { items: [] };
  return function cart(state = initial, action) {
    if (action.type !== 'cart/added') return state;
    // #region reducer
    // Bug 3 (inPlace): changes the list that is already there
    if (faults.has('inPlace')) {
      state.items.push(action.item);
      return state;
    }
    // Bug 4 (staleCount): `count` is carried over as it was
    return { ...state, items: [...state.items, action.item] };
    // #endregion reducer
  };
}

function BadgeFromCount() {
  const count = useSelector((/** @type {ShopState} */ state) => state.cart.count);
  return createElement('span', { 'data-testid': 'badge' }, count);
}

function BadgeFromItems() {
  const items = useSelector((/** @type {ShopState} */ state) => state.cart.items);
  return createElement('span', { 'data-testid': 'badge' }, items.length);
}

// Bug 5 (noSubscribe): the badge reads the store while rendering, and nothing tells it to again
function BadgeFromSnapshot() {
  const store = /** @type {import('redux').Store<ShopState>} */ (useStore());
  return createElement('span', { 'data-testid': 'badge' }, store.getState().cart.items.length);
}

function AddButton({ faults }) {
  const dispatch = useDispatch();
  // #region button
  // Bug 2 (wrongType): the reducer handles 'cart/added'
  const type = faults.has('wrongType') ? 'cart/add' : 'cart/added';
  const add = () => dispatch({ type, item: 'fuel-cell' });
  // Bug 1 (noDispatch): `() => add` never calls add
  const onClick = faults.has('noDispatch') ? () => add : add;
  // #endregion button
  return createElement('button', { 'data-testid': 'add', onClick }, 'Add to cart');
}

function Shop({ faults }) {
  let Badge = BadgeFromItems;
  if (faults.has('staleCount')) Badge = BadgeFromCount;
  if (faults.has('noSubscribe')) Badge = BadgeFromSnapshot;
  return createElement(
    Fragment,
    null,
    createElement('header', null, 'Cart ', createElement(Badge)),
    createElement(AddButton, { faults }),
  );
}

/** Builds the shop with the bugs named, reports its store as "Shop", and draws it. */
export function mountShop(faultNames) {
  const faults = new Set(faultNames);
  // #region store
  // The store reports to the MCP server, under the label "Shop"
  const reporter = reduxReporter({ identify: 'Shop' });
  const store = createStore(
    combineReducers({ cart: makeCartReducer(faults) }),
    applyMiddleware(reporter),
  );
  // #endregion store
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  flushSync(() =>
    root.render(createElement(Provider, { store, children: createElement(Shop, { faults }) })),
  );

  const badgeText = () => container.querySelector('[data-testid=badge]')?.textContent ?? '';
  console.log(`screen: badge ${badgeText()}`);
  return {
    badgeText,
    /** One click on "Add to cart", then what the screen shows once React has drawn it. */
    async click() {
      container.querySelector('button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
      console.log(`screen: badge ${badgeText()}`);
    },
    unmount() {
      flushSync(() => root.unmount());
      reporter.stopReporting();
      container.remove();
    },
  };
}
