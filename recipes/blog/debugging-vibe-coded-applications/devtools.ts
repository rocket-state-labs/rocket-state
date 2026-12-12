// The app's entry imports this file first. Reporting is on in development only.
// #region enable
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
// #endregion enable
