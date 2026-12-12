// A browser for the example: jsdom, with React's `act` turned on. Nothing here is the library's.
// Where a test has given the page a document already, that one is kept.
import { JSDOM } from 'jsdom';

const globals = globalThis as unknown as Record<string, unknown>;
if (typeof globals.document === 'undefined') {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost:5173/' });
  globals.window = dom.window;
  globals.document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
  });
}
globals.IS_REACT_ACT_ENVIRONMENT = true;

/** A new place on the page for one app to render into. */
export function newRoot(): HTMLElement {
  const element = document.createElement('div');
  document.body.append(element);
  return element;
}
