// dev.ts: the one place the session is switched on, behind a check the bundler settles.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// #region enable
export function enableAgentSession(): void {
  if (process.env.NODE_ENV !== 'production') {
    rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} });
  }
}
// #endregion enable
