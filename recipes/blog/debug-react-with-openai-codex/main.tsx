// main.tsx: the app's entry file: the session switch, in development only, then the list.
import React from 'react';
import { createRoot } from 'react-dom/client';
// #region session
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
// #endregion session
import { catalog } from './catalog.ts';
import { CatalogList } from './CatalogList.tsx';

createRoot(document.getElementById('root')!).render(<CatalogList store={catalog} />);
