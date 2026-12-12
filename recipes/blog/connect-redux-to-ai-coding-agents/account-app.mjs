// account-app.mjs: the session, and the account store with its two reporters.
import { rocketStateMcp } from 'rocket-state/adapters';

export * from './account.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
