// #region file
// Mounts the page in jsdom, the way a browser would, and gives a test or a script a user's hands:
// click a control by its test id, read a text. The server and the store are the real ones.
import { JSDOM } from 'jsdom';

export async function mountApp(folder: string) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { OrderSummary } = await import(`./${folder}/OrderSummary.tsx`);
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => {
    root.render(<OrderSummary />);
  });
  const find = (testId: string) =>
    dom.window.document.querySelector(`[data-testid="${testId}"]`) as HTMLElement;
  return {
    text: (testId: string) => find(testId).textContent,
    async click(testId: string) {
      await act(async () => {
        find(testId).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      });
    },
    close: () => dom.window.close(),
  };
}
// #endregion file
