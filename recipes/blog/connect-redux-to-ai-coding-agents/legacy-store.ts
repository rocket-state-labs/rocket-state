// legacy-store.ts: plain Redux, no Toolkit. createStore with the thunk middleware, and the
// reporter last. The shape of the cart in the Redux repository's shopping-cart example (a thunk
// that checks stock, then dispatches ADD_TO_CART), written again here; none of its code is used.
import {
  applyMiddleware,
  combineReducers,
  legacy_createStore as createStore,
  type Dispatch,
  type Middleware,
  type UnknownAction,
} from 'redux';
import { reduxReporter } from 'rocket-state/adapters/redux';

interface ShopState {
  cart: { addedIds: string[] };
  inventory: { stock: Record<string, number> };
}

type Thunk = (dispatch: Dispatch, getState: () => ShopState) => void;

// The thunk middleware, written out: a function is called, anything else is passed on
const thunk: Middleware<{ (thunk: Thunk): void }, ShopState> =
  ({ dispatch, getState }) =>
  (next) =>
  (action) =>
    typeof action === 'function' ? (action as Thunk)(dispatch, getState) : next(action);

function cart(
  state: ShopState['cart'] = { addedIds: [] },
  action: UnknownAction,
): ShopState['cart'] {
  if (action.type === 'ADD_TO_CART')
    return { addedIds: [...state.addedIds, action.productId as string] };
  return state;
}

function inventory(
  state: ShopState['inventory'] = { stock: { rocket: 2 } },
  action: UnknownAction,
): ShopState['inventory'] {
  if (action.type === 'ADD_TO_CART') {
    const productId = action.productId as string;
    return { stock: { ...state.stock, [productId]: state.stock[productId] - 1 } };
  }
  return state;
}

// #region store
export const store = createStore(
  combineReducers({ cart, inventory }),
  applyMiddleware(thunk, reduxReporter({ identify: 'Shop' })),
);
// #endregion store

export const addToCart =
  (productId: string): Thunk =>
  (dispatch, getState) => {
    if (getState().inventory.stock[productId] > 0) dispatch({ type: 'ADD_TO_CART', productId });
  };
