// redux-cart.ts: the Redux Toolkit cart with the reporter, as an app runs it. The session is
// turned on in development only; the Add button dispatches the slice's own action.
import { rocketStateMcp } from 'rocket-state/adapters';
import { added, type CartItem } from './cartSlice.ts';
import { store } from './reduxStore.ts';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

/** What the Add button does. */
export function addItem(item: CartItem): void {
  store.dispatch(added(item));
}
