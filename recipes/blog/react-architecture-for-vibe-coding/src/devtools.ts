// devtools.ts: imported first by the app's entry. Reporting is on in development only.
// #region enable
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} });
}
// #endregion enable
