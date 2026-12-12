// app.ts: the checkout machine (XState 5) and the checkout store (XState Store) in one app,
// reported to one session under two labels: `Checkout` and `Checkout store`.
import { createActor } from 'xstate';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportXStateStore, xstateInspector } from 'rocket-state/adapters/xstate';
import { checkoutMachine } from './checkout-machine.ts';
import { checkoutStore } from './checkout-store.ts';

// #region connect
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  }); // the session: what apps report to
}
export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }), // `identify` is the label the agent uses
}).start();
// #endregion connect

reportXStateStore(checkoutStore, { identify: 'Checkout store' });
export { checkoutStore };
