import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// Imported first by main.tsx, so that it is on before any pod is written.
//
// `import.meta.env.DEV` is settled when Vite builds: a production build carries
// none of the bridge. With it on, every pod, satellite and hook that has an
// `identify` label shows up in Redux DevTools, and in `npx rocket-state mcp`, where a
// coding agent reads what changed, who changed it and what that woke up.
if (import.meta.env.DEV) {
  rocketStateReduxDevTools.enable({ name: 'Mission control', mcp: {} });
}
