// mount.mjs: mounts the page in jsdom (a browser simulation for Node) under React, and returns
// what a test or a script needs: the text of an element, and a click.
import { JSDOM } from 'jsdom';
import { createElement as h } from 'react';

export async function mountApp(parts) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App.mjs');
  const document = dom.window.document;
  const root = createRoot(/** @type {HTMLElement} */ (document.getElementById('root')));
  await act(async () => {
    root.render(h(App, parts));
  });
  return {
    text: (testId) => document.querySelector(`[data-testid="${testId}"]`)?.textContent ?? null,
    async click(testId) {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      await act(async () => {
        element?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      });
    },
    async run(action) {
      await act(async () => {
        action();
      });
    },
    async close() {
      await act(async () => {
        root.unmount();
      });
      dom.window.close();
    },
  };
}
