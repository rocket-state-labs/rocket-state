// main.tsx: the page as a browser loads it, the cart's view with the session turned on in
// development, reporting to the default port. A Claude Code session drove this page in a browser
// (bundled with esbuild): the article's recorded session.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
// #region session
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
// #endregion session
import { CartView } from './app-before/CartView.tsx';

createRoot(document.getElementById('root')!).render(createElement(CartView));
