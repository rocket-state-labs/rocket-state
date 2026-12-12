// page-one-store.ts: the page with the fix, mounted, its session on in development.
import { rocketStateMcp } from 'rocket-state/adapters';
import { mountApp } from './mount.tsx';
import * as parts from './provider-one-store.tsx';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

export { useCart } from './stores.ts';

export const page = await mountApp(parts);
