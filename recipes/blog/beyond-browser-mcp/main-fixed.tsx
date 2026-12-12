// The gift shop as a browser loads it: a Zustand cart with the reporter, the session turned
// on in development and reporting to the default port. This one has the fix.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { rocketStateMcp } from 'rocket-state/adapters';
import { GiftShop } from './GiftShop.fixed.tsx';

// #region session
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
// #endregion session

createRoot(document.getElementById('root')!).render(createElement(GiftShop));
