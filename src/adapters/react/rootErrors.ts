import type { Component } from 'react';
import { readActiveSession } from '../../devtools/mcpSender';
import { readError, reportErrorEvent } from '../errorEvents';
import { componentNameOf, frameName, readFrameLines } from './stackFrames';
import {
  logCaughtAsReactDoes,
  logUncaughtAsReactDoes,
  reportGloballyAsReactDoes,
} from './rootErrorDefaults';

/** What React hands an error callback of a root: where in the tree the error was thrown. */
export interface RootErrorInfo {
  /** A frame per component, the one that threw first: `\n    at Profile (src/Profile.tsx:9:3)`. */
  componentStack?: string | null | undefined;
}

/** What React hands `onCaughtError`: also the class component that caught the error. */
export interface CaughtErrorInfo extends RootErrorInfo {
  errorBoundary?: Component<unknown> | null | undefined;
}

/**
 * An error callback of a root. Declared through a method, whose parameters TypeScript
 * compares both ways: React's types write `componentStack` as `string`, or as
 * `string | null`, from one release to another, and a handler typed either way is taken.
 */
type RootErrorCallback<Info> = { callback(error: unknown, errorInfo: Info): void }['callback'];

/** The three error callbacks of `createRoot` and `hydrateRoot`. */
export interface RootErrorHandlers {
  /** Called for an error an error boundary caught (React 19 and later). */
  onCaughtError?: RootErrorCallback<CaughtErrorInfo> | undefined;
  /** Called for an error thrown in rendering that no error boundary caught (React 19 and later). */
  onUncaughtError?: RootErrorCallback<RootErrorInfo> | undefined;
  /** Called for an error React recovered from, a hydration mismatch (React 18 and later). */
  onRecoverableError?: RootErrorCallback<RootErrorInfo> | undefined;
}

/** What `reportRootErrors()` returns: the three callbacks, to spread into a root's options. */
export interface RootErrorCallbacks {
  onCaughtError: RootErrorCallback<CaughtErrorInfo>;
  onUncaughtError: RootErrorCallback<RootErrorInfo>;
  onRecoverableError: RootErrorCallback<RootErrorInfo>;
}

/** How many component names an error event lists at most, the nearest to the error first. */
const MOST_COMPONENTS_LISTED = 5;

/** Tells the session that is on, if one is, of an error a root's callback was handed. */
function reportRootError(kind: string, error: unknown, errorInfo: RootErrorInfo | undefined): void {
  try {
    // (Nothing of the error is read while no session is on)
    if (readActiveSession() !== undefined) {
      const { name, message } = readError(error);
      const components = readFrameLines(String(errorInfo?.componentStack ?? ''))
        .map((frameLine) => componentNameOf(frameName(frameLine)))
        .filter(Boolean)
        .slice(0, MOST_COMPONENTS_LISTED);
      reportErrorEvent(kind, error, { message, name, components });
    }
  } catch {
    // Reporting never fails React's handling of the error
  }
}

/**
 * Reports the errors React hands a root to the MCP session that is on: what an error
 * boundary caught, what nothing caught, and what React recovered from (a hydration
 * mismatch, or a render that threw and then passed when React tried again). From React 19
 * such errors are no longer thrown again, so a coding agent that cannot read the console
 * learns of them only this way. It returns the three error
 * callbacks of a root, to spread into its options:
 *
 * ```tsx
 * createRoot(container, { ...reportRootErrors() }).render(<App />);
 * hydrateRoot(container, <App />, { ...reportRootErrors({ onCaughtError: logToService }) });
 * ```
 *
 * The server lists each as an event of its own, `error/react caught`,
 * `error/react uncaught` or `error/react recoverable`, with `error`
 * (`"TypeError: user is undefined"`) and the action `{ message, name, components }`: the
 * names of the first five components of React's component stack, the one that threw first
 * (`['Profile', 'ErrorBoundary', 'App']`; React's own elements, `div`, are left out). Never
 * the stack, nor the error itself (React 18.0 and 18.1 hand over no component stack: no
 * component is listed there). It counts them in `status`.
 *
 * Giving a root one of these callbacks replaces what React does by default for that kind
 * of error, so each callback then does what React's default does, unless the app hands
 * its own (`reportRootErrors({ onCaughtError })`), which is called instead, after the
 * report, as React would call it. React's defaults, as React 19.0 to 19.3 have them: in
 * development, a caught error is logged with `console.error` and two sentences naming the
 * component that threw and the error boundary, an uncaught one is handed to
 * `reportError()` and followed by a `console.warn` that suggests an error boundary; in a
 * production build, a caught error is logged with `console.error` alone and an uncaught one
 * handed to `reportError()`; a recoverable one is handed to `reportError()` in both. (Where
 * there is no `reportError`, React 19 dispatches an `error` event on `window`, or emits
 * `uncaughtException` on Node's `process`, or logs; React 18 logs.) The console therefore
 * reads as it does without this, except that the name in React's sentences is the first
 * frame of the component stack, which differs from React's where a `displayName` or a
 * `forwardRef` renames a component, that an error a Server Component threw is logged
 * without the badge React puts before it, and that React 19.0's own default also hands
 * React DevTools the component stack for its two lines, through React's internals, which
 * this does not touch. Production or development is read from `process.env.NODE_ENV`, as
 * React's own entry chooses its build.
 *
 * It reports only while a session is on, never throws, and keeps nothing. React 18 calls
 * only `onRecoverableError`; React 16.8 and 17 have no such options, and these callbacks
 * are never called there.
 */
export function reportRootErrors(handlers: RootErrorHandlers = {}): RootErrorCallbacks {
  const {
    onCaughtError = logCaughtAsReactDoes,
    onUncaughtError = logUncaughtAsReactDoes,
    onRecoverableError = reportGloballyAsReactDoes,
  } = handlers;
  return {
    onCaughtError: (error, errorInfo) => {
      reportRootError('react caught', error, errorInfo);
      onCaughtError(error, errorInfo);
    },
    onUncaughtError: (error, errorInfo) => {
      reportRootError('react uncaught', error, errorInfo);
      onUncaughtError(error, errorInfo);
    },
    onRecoverableError: (error, errorInfo) => {
      reportRootError('react recoverable', error, errorInfo);
      onRecoverableError(error, errorInfo);
    },
  };
}
