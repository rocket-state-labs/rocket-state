// dom.mjs: a page for the counts to render into. jsdom, with React's act turned on. Nothing here
// is a state library's: every file of this example imports it first.
import { JSDOM } from 'jsdom';

const page = new JSDOM('<!doctype html>', { url: 'http://localhost/' });
Object.assign(globalThis, {
  window: page.window,
  document: page.window.document,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: page.window.navigator,
  configurable: true,
});

export const rootElement = page.window.document.body.appendChild(
  page.window.document.createElement('div'),
);
