'use client';

import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// The browser's side of the bridge: Redux DevTools, and `npx rocket-state mcp` on the
// default port. `process.env.NODE_ENV` is settled when Next builds, so a production
// build carries none of it. Rendered first in the layout, so it is on before any
// pod is written.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  rocketStateReduxDevTools.enable({ name: 'Next.js browser', mcp: {} });
}

export function DevTools() {
  return null;
}
