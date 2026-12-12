// dom.ts: gives Node a page to render into (jsdom), so the component can be clicked without a
// browser. jsdom is a DOM, not a browser tool: a click on it is a script's click.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Event: dom.window.Event,
  MouseEvent: dom.window.MouseEvent,
  IS_REACT_ACT_ENVIRONMENT: true,
});

export const root = dom.window.document.getElementById('root') as HTMLElement;
export const page = dom.window;
