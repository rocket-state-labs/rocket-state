import { createRequire } from 'node:module';
import * as toolkit from '@reduxjs/toolkit';

/**
 * What the Redux Toolkit tests need to know of the Toolkit installed: they run against
 * every release from 1.0.0 on, and make their stores the way each one takes them.
 */

// (Read with a string: `version` is an internal name of the engine, which the run with
// the short names shortens wherever it is written as a property)
const toolkitVersion = (
  createRequire(import.meta.url)('@reduxjs/toolkit/package.json') as Record<string, string>
)['version'];

/** `true` when the Toolkit installed is `major.minor` or later. */
export function isToolkitAtLeast(major: number, minor: number): boolean {
  const [installedMajor, installedMinor] = toolkitVersion.split('.').map(Number);
  return installedMajor > major || (installedMajor === major && installedMinor >= minor);
}

/** Toolkit 1.0 to 1.9 export it; Toolkit 2 hands it to the `middleware` function only. */
type GetDefaultMiddlewareExport = (options?: object) => unknown[];

function configureStoreWithMiddlewareList(options: { middleware?: unknown }): unknown {
  const middleware = options.middleware;
  if (isToolkitAtLeast(1, 4) || typeof middleware !== 'function') {
    return toolkit.configureStore(options as never);
  }
  const getDefaultMiddleware = (toolkit as unknown as Record<string, GetDefaultMiddlewareExport>)[
    'getDefaultMiddleware'
  ];
  return toolkit.configureStore({
    ...options,
    middleware: middleware(getDefaultMiddleware),
  } as never);
}

/**
 * Toolkit's `configureStore`, which takes `middleware` as the function Toolkit 1.4 and
 * later take, `(getDefaultMiddleware) => getDefaultMiddleware().concat(reporter)`, on
 * every Toolkit. Before 1.4 the option is the list itself: the function is called here
 * with the `getDefaultMiddleware` those versions export, whose list has the same `concat`.
 */
export const configureStoreOnAnyToolkit =
  configureStoreWithMiddlewareList as unknown as typeof toolkit.configureStore;
