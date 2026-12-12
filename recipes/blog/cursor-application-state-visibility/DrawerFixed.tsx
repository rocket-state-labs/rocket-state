// DrawerFixed.tsx: the same drawer, subscribed: React renders it again when drawerOpen changes.
import React from 'react';
import { useUi } from './stores.ts';

export function Drawer() {
  // #region fix
  const drawerOpen = useUi((ui) => ui.drawerOpen);
  const closeDrawer = useUi((ui) => ui.closeDrawer);
  // #endregion fix
  return (
    <aside id="cart-drawer" data-open={String(drawerOpen)} hidden={!drawerOpen}>
      <h2>Your cart</h2>
      <button id="close-drawer" onClick={closeDrawer}>
        Close
      </button>
    </aside>
  );
}
