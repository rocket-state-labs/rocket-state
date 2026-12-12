// app-fixed.mjs: the app again, with the fixed machine.
import { createActor } from 'xstate';
import { rocketStateMcp } from 'rocket-state/adapters';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { checkoutMachine } from './checkout-machine-fixed.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
