// main.ts: the app's entry. It turns the session on, in development only, and its Add button
// dispatches `cart/added`.
import { rocketStateMcp } from 'rocket-state/adapters';
import { added, store } from './store.ts';

// #region enable
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion enable

/** What the Add button does. */
export function addToCart(id: string, price: number): void {
  store.dispatch(added({ id, price }));
}
