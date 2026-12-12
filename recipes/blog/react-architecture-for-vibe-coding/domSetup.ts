// Gives Node a browser page to render into, before React is loaded.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:5173/',
});
const globals = globalThis as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.HTMLElement = dom.window.HTMLElement;
globals.Node = dom.window.Node;
globals.MouseEvent = dom.window.MouseEvent;
// Tells React that this is a test environment, so it lets act() flush renders
globals.IS_REACT_ACT_ENVIRONMENT = true;
