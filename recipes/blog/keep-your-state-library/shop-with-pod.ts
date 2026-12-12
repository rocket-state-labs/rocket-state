// shop-with-pod.ts: the same two stores, untouched, and a pod for one new feature. An app with
// pods turns the session on with the bridge, and the adapters report into that session.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { saveForLater, takeOut } from './saved.ts';
import { cartAdded, shop } from './shop.ts';
import { ui } from './ui.ts';

// #region switch
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}
// #endregion switch

// "Save for later": the item goes into the pod.
export function clickSaveForLater(): void {
  saveForLater('fuel-cell');
}

// "Move to cart": one click writes to the pod, to Redux and to Zustand.
export function clickMoveToCart(): void {
  takeOut('fuel-cell');
  shop.dispatch(cartAdded({ id: 'fuel-cell', price: 40 }));
  ui.getState().openCart();
}
