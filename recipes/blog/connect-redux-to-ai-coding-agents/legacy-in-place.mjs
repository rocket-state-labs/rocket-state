// legacy-in-place.mjs: plain Redux with a hand-written reducer that changes its state in place.
// The store holds the new item, and no subscriber that compares objects hears of it.
import { applyMiddleware, legacy_createStore as createStore } from 'redux';
import { reduxReporter } from 'rocket-state/adapters/redux';

function cart(state = { addedIds: /** @type {string[]} */ ([]) }, action) {
  if (action.type === 'ADD_TO_CART') state.addedIds.push(action.productId);
  return state;
}

export const store = createStore(cart, applyMiddleware(reduxReporter({ identify: 'Legacy' })));
