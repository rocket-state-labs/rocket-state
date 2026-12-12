// page-two-stores.mjs: the page with the bug, mounted, its session on in development.
import { rocketStateMcp } from 'rocket-state/adapters';
import { mountApp } from './mount.mjs';
import * as parts from './provider-two-stores.mjs';

// #region enable
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion enable

export { useCart } from './stores.mjs';

export const page = await mountApp(parts);
