// DrawerBuggy.tsx: the drawer as it was written: it reads the store once, when it renders.
import React from 'react';
import { useUi } from './stores.ts';

// #region drawer
export function Drawer() {
  const drawerOpen = useUi.getState().drawerOpen;
  return (
    <aside id="cart-drawer" data-open={String(drawerOpen)} hidden={!drawerOpen}>
      <h2>Your cart</h2>
      <button id="close-drawer" onClick={useUi.getState().closeDrawer}>
        Close
      </button>
    </aside>
  );
}
// #endregion drawer
