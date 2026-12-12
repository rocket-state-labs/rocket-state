// legacy-app.mjs: the session, and the two plain-Redux stores.
import { rocketStateMcp } from 'rocket-state/adapters';

export { addToCart, store } from './legacy-store.mjs';
export { store as inPlaceStore } from './legacy-in-place.mjs';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
