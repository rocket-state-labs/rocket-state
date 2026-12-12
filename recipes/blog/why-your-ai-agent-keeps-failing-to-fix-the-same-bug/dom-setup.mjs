// dom-setup.mjs: a page for React to draw into, in Node. It is set up before React is imported,
// so that react-dom finds it. jsdom is a simulated browser: the click is a DOM click, not a
// person's or a browser tool's.
import { JSDOM } from 'jsdom';

const page = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost:5173/',
});
Object.assign(globalThis, {
  window: page.window,
  document: page.window.document,
  HTMLElement: page.window.HTMLElement,
});
Object.defineProperty(globalThis, 'navigator', {
  value: page.window.navigator,
  configurable: true,
});
