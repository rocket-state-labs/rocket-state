// account-app.ts: the session, and the account store with its two reporters.
import { rocketStateMcp } from 'rocket-state/adapters';

export * from './account.ts';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
