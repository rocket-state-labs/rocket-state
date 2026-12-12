// legacy-store.mjs: plain Redux, no Toolkit. createStore with the thunk middleware, and the
// reporter last. The shape of the cart in the Redux repository's shopping-cart example (a thunk
// that checks stock, then dispatches ADD_TO_CART), written again here; none of its code is used.
import { applyMiddleware, combineReducers, legacy_createStore as createStore } from 'redux';
import { reduxReporter } from 'rocket-state/adapters/redux';

// The thunk middleware, written out: a function is called, anything else is passed on
const thunk =
  ({ dispatch, getState }) =>
  (next) =>
  (action) =>
    typeof action === 'function' ? action(dispatch, getState) : next(action);

function cart(state = { addedIds: /** @type {string[]} */ ([]) }, action) {
  if (action.type === 'ADD_TO_CART') return { addedIds: [...state.addedIds, action.productId] };
  return state;
}

function inventory(
  state = { stock: /** @type {Record<string, number>} */ ({ rocket: 2 }) },
  action,
) {
  if (action.type === 'ADD_TO_CART') {
    return { stock: { ...state.stock, [action.productId]: state.stock[action.productId] - 1 } };
  }
  return state;
}

// #region store
export const store = createStore(
  combineReducers({ cart, inventory }),
  applyMiddleware(thunk, reduxReporter({ identify: 'Shop' })),
);
// #endregion store

export const addToCart = (productId) => (dispatch, getState) => {
  if (getState().inventory.stock[productId] > 0) dispatch({ type: 'ADD_TO_CART', productId });
};
