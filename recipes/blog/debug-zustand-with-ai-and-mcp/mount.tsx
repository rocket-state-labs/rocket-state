// mount.tsx: mounts the page in jsdom (a browser simulation for Node) under React, and returns
// what a test or a script needs: the text of an element, and a click.
import { JSDOM } from 'jsdom';
import type { CartParts } from './App.tsx';

export async function mountApp(parts: CartParts) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App.tsx');
  const document = dom.window.document;
  const root = createRoot(document.getElementById('root') as HTMLElement);
  await act(async () => {
    root.render(<App {...parts} />);
  });
  return {
    text: (testId: string) =>
      document.querySelector(`[data-testid="${testId}"]`)?.textContent ?? null,
    async click(testId: string) {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      await act(async () => {
        element?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      });
    },
    async run(action: () => void) {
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
