import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// Settled at build time, so a production build carries none of it. In development
// every dispatch shows in Redux DevTools as `reducerPod/Flights` with its action as
// payload, and in `npx rocket-state mcp` for a coding agent.
if (import.meta.env.DEV) {
  rocketStateReduxDevTools.enable({ name: 'Flight board', mcp: {} });
}
