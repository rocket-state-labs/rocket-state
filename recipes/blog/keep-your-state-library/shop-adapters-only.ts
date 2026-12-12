// shop-adapters-only.ts: the shop as it is today, two libraries and no pods. One switch, in
// development only, turns the session on.
import { rocketStateMcp } from 'rocket-state/adapters';
import { cartAdded, shop } from './shop.ts';
import { ui } from './ui.ts';

// #region switch
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion switch

// "Add to cart": the click dispatches to Redux and opens the cart drawer in Zustand.
export function clickAddToCart(): void {
  shop.dispatch(cartAdded({ id: 'fuel-cell', price: 40 }));
  ui.getState().openCart();
}
