import { expect, vi } from 'vitest';
import type { ShownEvent } from '../../docs/.vitepress/theme/landing/stores/storeEvents';
import type { McpServerUnderTest } from './mcpServer';

/**
 * For the tests of the home page's code section (`docs.homeStores.*`). The samples it shows
 * import `rocket-state/...` as an app does; these map those names to the library's source.
 */
export const SAMPLES_FOLDER = '../docs/.vitepress/theme/landing/stores/samples/';

const ENTRY_SOURCES: Record<string, () => Promise<unknown>> = {
  'rocket-state': () => import('../../src/index'),
  'rocket-state/devtools': () => import('../../src/devtools/index'),
  'rocket-state/adapters': () => import('../../src/adapters/index'),
  'rocket-state/adapters/redux': () => import('../../src/adapters/redux/index'),
  'rocket-state/adapters/zustand': () => import('../../src/adapters/zustand/index'),
  'rocket-state/adapters/mobx': () => import('../../src/adapters/mobx/index'),
  'rocket-state/adapters/valtio': () => import('../../src/adapters/valtio/index'),
  'rocket-state/adapters/jotai': () => import('../../src/adapters/jotai/index'),
  'rocket-state/adapters/recoil': () => import('../../src/adapters/recoil/index'),
  'rocket-state/adapters/legend-state': () => import('../../src/adapters/legend-state/index'),
  'rocket-state/adapters/xstate': () => import('../../src/adapters/xstate/index'),
  'rocket-state/adapters/react': () => import('../../src/adapters/react/index'),
  'rocket-state/adapters/tanstack-query': () => import('../../src/adapters/tanstack-query/index'),
};

/**
 * A fresh copy of the library for the next sample, each name an app imports mapped to it.
 * Every sample labels its store `Cart`: one copy per sample keeps the stores of the samples
 * run before it out of this one's session.
 */
export function loadFreshLibrary(): void {
  vi.resetModules();
  for (const [name, load] of Object.entries(ENTRY_SOURCES)) {
    vi.doMock(name, load);
  }
}

/** The fields of an event the section shows, as `get_event` returned them. */
function shownFieldsOf(event: Record<string, unknown>): ShownEvent {
  const shown: ShownEvent = { type: String(event.type), changes: [] };
  if (event.origin !== undefined) {
    shown.origin = String(event.origin);
  }
  if (event.action !== undefined) {
    shown.action = event.action;
  }
  shown.changes = event.changes as ShownEvent['changes'];
  return shown;
}

/**
 * The last event of `expected.type` after `cursor`, read as an agent reads it, compared with
 * what the section shows.
 */
export async function expectEventAfter(
  server: McpServerUnderTest,
  cursor: unknown,
  expected: ShownEvent,
): Promise<void> {
  await server.callTool('wait_for_event', {
    since: cursor,
    match: expected.type,
    timeoutMs: 10_000,
  });
  const listed = await server.callTool('list_events', { since: cursor });
  const events = (listed.events as Array<{ id: number; type: string }>).filter(
    (event) => event.type === expected.type,
  );
  const detail = await server.callTool('get_event', { id: events[events.length - 1].id });
  expect(shownFieldsOf(detail)).toEqual(expected);
}

/**
 * The cursor that marks now, once the app is connected and the store has said what it holds.
 * (A wait from before the app connected would be a wait in no session: the status is asked.)
 */
export async function cursorOnceReported(
  server: McpServerUnderTest,
  label?: string,
): Promise<unknown> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const status = await server.callTool('status');
    const labels = (status.labels ?? []) as Array<{ label: string; source: string }>;
    const isReady =
      status.connected === true &&
      (label === undefined || labels.some((entry) => `${entry.source}/${entry.label}` === label));
    if (isReady) {
      return status.cursor;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`${label ?? 'The app'} never reported`);
}

/**
 * A document for the samples that render with React, in a test file of the `core` project:
 * there the samples' `rocket-state/...` imports can be mapped (the `react` project's
 * transform refuses a name it cannot resolve before any mock is in place). Call it before
 * React DOM is first imported, which decides at load whether it has a DOM.
 */
export async function provideDocument(): Promise<() => void> {
  // (jsdom ships no types, and this needs its one constructor: the name is kept from the checker)
  const jsdomName = 'jsdom';
  const { JSDOM } = (await import(jsdomName)) as {
    JSDOM: new (html: string) => { window: Window & Record<string, unknown> };
  };
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  const globals = globalThis as Record<string, unknown>;
  const names = ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'MouseEvent'];
  const previous = names.map((name) => [name, globals[name]] as const);
  for (const name of names) {
    // (`navigator` is a getter of Node's own: it is defined over, not assigned)
    Object.defineProperty(globalThis, name, {
      value: name === 'window' ? dom.window : dom.window[name],
      configurable: true,
      writable: true,
    });
  }
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  return () => {
    for (const [name, value] of previous) {
      Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    }
    dom.window.close();
  };
}
