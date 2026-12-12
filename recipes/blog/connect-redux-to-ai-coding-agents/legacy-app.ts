// legacy-app.ts: the session, and the two plain-Redux stores.
import { rocketStateMcp } from 'rocket-state/adapters';

export { addToCart, store } from './legacy-store.ts';
export { store as inPlaceStore } from './legacy-in-place.ts';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
