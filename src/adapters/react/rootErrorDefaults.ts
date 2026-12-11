import * as React from 'react';
import { frameName, readFrameLines } from './stackFrames';
import type { CaughtErrorInfo, RootErrorInfo } from './rootErrors';

/**
 * What React DOM does with an error of a root that was given no callback for it
 * (`defaultOnCaughtError`, `defaultOnUncaughtError` and `defaultOnRecoverableError` in
 * `react-dom-client.development.js` and `.production.js` of React 19.0 to 19.3, and
 * `defaultOnRecoverableError` of React 18): `reportRootErrors()` hands an error here when
 * the app gave no callback of its own, so that the console reads as without it.
 */

/** Whether React runs its development build, which it chooses by the same test. */
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    // No `process`, and no bundler that replaced it: React's own entry could not have loaded
    return false;
  }
}

/** The name React gives the component that threw: the first frame of the component stack. */
function nameThrower(errorInfo: RootErrorInfo | undefined): string | undefined {
  try {
    const [firstFrameLine = ''] = readFrameLines(String(errorInfo?.componentStack ?? ''));
    const name = frameName(firstFrameLine);
    return /^[\w$-]+$/.test(name) ? name : undefined;
  } catch {
    // (React's own default reads no stack, and never fails on one)
    return undefined;
  }
}

/**
 * React's `reportGlobalError`: `reportError()`, which a browser makes an uncaught error
 * of. Where there is none, React 19 dispatches an `error` event on `window` and logs the
 * error unless a listener cancelled it, or emits `uncaughtException` on Node's `process`,
 * or logs it; React 18 logs it.
 */
export function reportGloballyAsReactDoes(error: unknown): void {
  const globals = globalThis as {
    reportError?: (error: unknown) => void;
    window?: Window & { ErrorEvent?: typeof ErrorEvent };
    process?: { emit?: (name: string, error: unknown) => void };
  };
  if (typeof globals.reportError === 'function') {
    globals.reportError(error);
    return;
  }
  // (`version` read by its name in brackets: the build shortens that name where it is a property)
  if (Number.parseInt(React['version'], 10) >= 19) {
    const page = globals.window;
    if (typeof page === 'object' && typeof page.ErrorEvent === 'function') {
      const errorMessage = (error as { message?: unknown } | null)?.message;
      const message = typeof errorMessage === 'string' ? errorMessage : String(error);
      const event = new page.ErrorEvent('error', {
        bubbles: true,
        cancelable: true,
        message,
        error,
      });
      // (A listener that cancels the event has handled the error)
      if (!page.dispatchEvent(event)) {
        return;
      }
    } else if (typeof globals.process?.emit === 'function') {
      globals.process.emit('uncaughtException', error);
      return;
    }
  }
  console.error(error);
}

/** React 19's default for an error no error boundary caught. */
export function logUncaughtAsReactDoes(error: unknown, errorInfo: RootErrorInfo): void {
  reportGloballyAsReactDoes(error);
  if (isDevelopment()) {
    const thrower = nameThrower(errorInfo);
    console.warn(
      '%s\n\n%s\n',
      thrower
        ? `An error occurred in the <${thrower}> component.`
        : 'An error occurred in one of your React components.',
      'Consider adding an error boundary to your tree to customize error handling behavior.\n' +
        'Visit https://react.dev/link/error-boundaries to learn more about error boundaries.',
    );
  }
}

/** React 19's default for an error an error boundary caught. */
export function logCaughtAsReactDoes(error: unknown, errorInfo: CaughtErrorInfo): void {
  if (!isDevelopment()) {
    console.error(error);
    return;
  }
  const thrower = nameThrower(errorInfo);
  const boundaryClass = errorInfo?.errorBoundary?.constructor as
    { displayName?: string; name?: string } | undefined;
  console.error(
    '%o\n\n%s\n\n%s\n',
    error,
    thrower
      ? `The above error occurred in the <${thrower}> component.`
      : 'The above error occurred in one of your React components.',
    'React will try to recreate this component tree from scratch using the error boundary ' +
      `you provided, ${boundaryClass?.displayName || boundaryClass?.name || 'Anonymous'}.`,
  );
}
