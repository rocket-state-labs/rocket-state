// #region file
// Gives Node a browser-like page (jsdom) before React is loaded. jsdom stands in for the
// browser the agent would drive: it is a DOM, not a browser tool.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:5173/',
});
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.HTMLElement = dom.window.HTMLElement;
globals.Event = dom.window.Event;
globals.HTMLInputElement = dom.window.HTMLInputElement;
globals.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
// #endregion file
