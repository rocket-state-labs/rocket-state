// main.mjs: the app's entry. Reporting is on in development only.
// #region main
import { rocketStateMcp } from 'rocket-state/adapters';
import './cart.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion main
