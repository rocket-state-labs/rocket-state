// dom.ts: a page for the counts to render into. jsdom, with React's act turned on. Nothing here is
// a state library's: every file of this example that renders imports it first. Where a test has
// given the page a document already, that one is kept.
import { JSDOM } from 'jsdom';

const globals = globalThis as unknown as Record<string, unknown>;
if (typeof globals.document === 'undefined') {
  const page = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
  globals.window = page.window;
  globals.document = page.window.document;
  Object.defineProperty(globalThis, 'navigator', {
    value: page.window.navigator,
    configurable: true,
  });
}
globals.IS_REACT_ACT_ENVIRONMENT = true;

export const rootElement: HTMLElement = document.body.appendChild(document.createElement('div'));
