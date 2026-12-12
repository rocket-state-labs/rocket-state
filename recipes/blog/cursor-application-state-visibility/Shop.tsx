// Shop.tsx: the page: a button that adds a fuel cell, a badge with the count, and the drawer.
// Shop itself reads no store, so a change of a store renders only what subscribes to it.
import React, { Profiler, type ComponentType, type ProfilerOnRenderCallback } from 'react';
import { useCart, useUi } from './stores.ts';

function CartBadge() {
  const count = useCart((cart) => cart.items.length);
  return <span id="cart-badge">{count}</span>;
}

function AddToCart() {
  const onClick = () => {
    useCart.getState().add('fuel-cell');
    useUi.getState().openDrawer();
  };
  return (
    <button id="add-to-cart" onClick={onClick}>
      Add a fuel cell
    </button>
  );
}

export function Shop({
  Drawer,
  onDrawerRender,
}: {
  Drawer: ComponentType;
  onDrawerRender: ProfilerOnRenderCallback;
}) {
  return (
    <main>
      <AddToCart />
      <CartBadge />
      <Profiler id="Drawer" onRender={onDrawerRender}>
        <Drawer />
      </Profiler>
    </main>
  );
}
