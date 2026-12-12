// page.mjs: a page for React to render into, made with jsdom, so the checkout runs in Node.
// Imported before React. jsdom is a DOM, not a browser: nothing here is what a browser tool sees.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:5173/',
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
// React's `act` runs each step's renders and effects before it returns
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
