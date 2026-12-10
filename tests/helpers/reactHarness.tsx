import React, { type ReactElement, type ReactNode } from 'react';
import ReactDom from 'react-dom';
import { getPodNode } from '../../src/handle';

/**
 * A tiny, React-version-agnostic test harness (React 16.8 through 19).
 *
 * `@testing-library/react` is tied to specific React majors, and CI runs this
 * suite against 16.8.0, 17.0.2, 18.3.1 and 19.x. This file therefore detects at
 * runtime what the installed React offers and never statically imports an API
 * that an older version lacks.
 */

// Tells React 18+ that updates are wrapped in `act()`, so it does not warn
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ActCallback = () => void;
type ActFunction = (callback: ActCallback) => unknown;

interface ConcurrentRoot {
  render(element: ReactElement): void;
  unmount(): void;
}

interface ClientModule {
  createRoot(container: Element): ConcurrentRoot;
}

/** The legacy root API of React 16 / 17 (absent from the React 19 type definitions). */
interface LegacyDomModule {
  render(element: ReactElement, container: Element): void;
  unmountComponentAtNode(container: Element): boolean;
}

interface ActModule {
  act?: ActFunction;
}

/**
 * Imports a module that may not exist in the installed React version. The
 * specifier is a parameter, so the bundler leaves the import to runtime instead
 * of failing to resolve `react-dom/client` on React 16 / 17.
 */
async function importOptionalModule<Module>(specifier: string): Promise<Module | undefined> {
  try {
    const namespace = (await import(/* @vite-ignore */ specifier)) as Module & {
      default?: Module;
    };
    // CommonJS modules may expose their exports only on `default`
    return { ...namespace.default, ...namespace };
  } catch {
    return undefined;
  }
}

async function loadAct(): Promise<ActFunction> {
  // React 18.3+ and 19 export `act` from `react` itself
  const reactAct = (React as unknown as ActModule).act;
  if (reactAct !== undefined) {
    return reactAct;
  }
  // React 16.8 – 18.2 export it from `react-dom/test-utils`
  const testUtilsModule = await importOptionalModule<ActModule>('react-dom/test-utils');
  if (testUtilsModule?.act !== undefined) {
    return testUtilsModule.act;
  }
  throw new Error('reactHarness: this React version provides no act()');
}

const actImplementation = await loadAct();
const clientModule = await importOptionalModule<ClientModule>('react-dom/client');

/**
 * Runs `callback` and flushes every render and effect it caused before returning.
 * Synchronous only: React 16.8's `act()` does not support async callbacks, so tests
 * await promises outside `act()` and then flush with a synchronous `act()`.
 */
export function act(callback: ActCallback): void {
  actImplementation(() => {
    callback();
  });
}

interface MountedRoot {
  container: HTMLElement;
  renderElement(element: ReactElement): void;
  unmountRoot(): void;
}

/** Uses `createRoot` on React 18+ and the legacy `ReactDOM.render` on React 16 / 17. */
function createMountedRoot(container: HTMLElement): MountedRoot {
  if (clientModule?.createRoot !== undefined) {
    const concurrentRoot = clientModule.createRoot(container);
    return {
      container,
      renderElement: (element) => concurrentRoot.render(element),
      unmountRoot: () => concurrentRoot.unmount(),
    };
  }
  const legacyDom = ReactDom as unknown as LegacyDomModule;
  return {
    container,
    renderElement: (element) => legacyDom.render(element, container),
    unmountRoot: () => {
      legacyDom.unmountComponentAtNode(container);
    },
  };
}

/** Every root mounted by `render()` that has not been unmounted yet. */
const mountedRoots = new Set<MountedRoot>();

function unmountMountedRoot(mountedRoot: MountedRoot): void {
  if (!mountedRoots.has(mountedRoot)) {
    return;
  }
  mountedRoots.delete(mountedRoot);
  act(() => mountedRoot.unmountRoot());
  mountedRoot.container.remove();
}

export interface RenderResult {
  container: HTMLElement;
  rerender(element: ReactElement): void;
  unmount(): void;
}

/** Mounts `element` into a fresh container attached to `document.body`. */
export function render(element: ReactElement): RenderResult {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const mountedRoot = createMountedRoot(container);
  mountedRoots.add(mountedRoot);
  act(() => mountedRoot.renderElement(element));

  return {
    container,
    rerender: (nextElement) => {
      act(() => mountedRoot.renderElement(nextElement));
    },
    unmount: () => unmountMountedRoot(mountedRoot),
  };
}

/** Unmounts every root still mounted and removes its container. Call it in `afterEach`. */
export function cleanup(): void {
  for (const mountedRoot of Array.from(mountedRoots)) {
    unmountMountedRoot(mountedRoot);
  }
}

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  caughtError: Error | undefined;
}

/**
 * Catches an error thrown while React renders its subtree and shows its message
 * instead. A class component, because that is the only kind of error boundary
 * React offers (`getDerivedStateFromError` exists since React 16.6).
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { caughtError: undefined };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { caughtError: error };
  }

  override render(): ReactNode {
    if (this.state.caughtError !== undefined) {
      return `Caught: ${this.state.caughtError.message}`;
    }
    return this.props.children;
  }
}

/**
 * Runs `work` without the error reports an error boundary's caught error causes,
 * which would only clutter the test output:
 *  - every React version logs the caught error with `console.error`;
 *  - React 16 – 18 rethrow it inside a fake DOM event in development, which jsdom
 *    reports as uncaught unless the window `error` event is cancelled (React then
 *    also skips its own log for that error).
 */
export function silenceErrorReports(work: () => void): void {
  const originalConsoleError = console.error;
  const cancelErrorEvent = (event: Event) => event.preventDefault();
  console.error = () => {};
  window.addEventListener('error', cancelErrorEvent);
  try {
    work();
  } finally {
    window.removeEventListener('error', cancelErrorEvent);
    console.error = originalConsoleError;
  }
}

/** How many satellites, computed pods and hooks are subscribed to a pod right now. */
export function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}
