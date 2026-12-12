// mount.tsx: renders the shop into a page (jsdom) under React's act(), as a test would, and reads
// the page back as a person would see it. jsdom is a DOM, not a browser tool: a click on it is a
// script's click.
import React, { act, type ComponentType } from 'react';
import { JSDOM } from 'jsdom';
import { Shop } from './Shop.tsx';

export async function mountShop(Drawer: ComponentType) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const drawerCommits: string[] = [];
  const document = dom.window.document;
  const root = createRoot(document.getElementById('root')!);
  await act(async () => {
    root.render(
      <Shop Drawer={Drawer} onDrawerRender={(_id, phase) => drawerCommits.push(phase)} />,
    );
  });
  return {
    drawerCommits,
    /** What a person would see: is the drawer shown, what does the badge say. */
    readPage() {
      const drawer = document.getElementById('cart-drawer')!;
      return {
        drawerShown: !drawer.hidden,
        drawerDataOpen: drawer.getAttribute('data-open'),
        badge: document.getElementById('cart-badge')!.textContent,
      };
    },
    async click(id: string) {
      await act(async () => {
        document.getElementById(id)!.click();
      });
    },
    unmount: () => act(async () => root.unmount()),
  };
}
