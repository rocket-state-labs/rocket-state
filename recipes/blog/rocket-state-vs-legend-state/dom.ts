// A browser for the examples: jsdom, with React's `act` turned on. Nothing here is the library's.
// Where a test has given the page a document already, that one is kept.
import { JSDOM } from 'jsdom';

// React's development build, when a <Profiler> is in the tree, writes every render to the
// browser's performance track and compares props object by object to do it; with Legend-State
// 2.1.15's observables passed as props, that developer-tool feature throws. React turns it off
// where console.timeStamp is missing, which changes no render and no count, so it is off for all
// three apps. React reads it as it loads: this file is imported first.
(console as { timeStamp?: unknown }).timeStamp = undefined;

const globals = globalThis as unknown as Record<string, unknown>;
if (typeof globals.document === 'undefined') {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost:5173/' });
  globals.window = dom.window;
  globals.document = dom.window.document;
  globals.localStorage = dom.window.localStorage;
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
