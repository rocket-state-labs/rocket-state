import React from 'react';

/**
 * React's `act()`, wherever the installed React keeps it: `react` exports it from 18.3.1
 * on, and React 16.8.0 to 18.3.0 have it in `react-dom/test-utils` alone. A test takes
 * `act` from here (or from `reactHarness`, which does) and never from `react`: read there,
 * it is `undefined` on every React 18 before 18.3.1.
 *
 * This file sets nothing: a test that must run without `IS_REACT_ACT_ENVIRONMENT`, which
 * `reactHarness` sets as it loads, imports this one.
 */

type ActFunction = (callback: () => void) => unknown;

interface ActModule {
  act?: ActFunction;
}

async function loadAct(): Promise<ActFunction> {
  const reactAct = (React as unknown as ActModule).act;
  if (reactAct !== undefined) {
    return reactAct;
  }
  // (Named in a variable, so that the bundler leaves the import to run time)
  const testUtilsEntry = 'react-dom/test-utils';
  const testUtils = (await import(/* @vite-ignore */ testUtilsEntry)) as ActModule & {
    default?: ActModule;
  };
  // (A CommonJS module may have its exports on `default` only)
  const testUtilsAct = testUtils.act ?? testUtils.default?.act;
  if (testUtilsAct === undefined) {
    throw new Error('reactAct: this React version provides no act()');
  }
  return testUtilsAct;
}

/**
 * Runs the callback and flushes every render and effect it caused. Its callback is
 * synchronous on React 16.8, whose `act()` takes no promise.
 */
export const actImplementation = await loadAct();

/** An `act()` whose work may be a promise, and which is awaited. */
export type AsyncAct = (work: () => Promise<void> | void) => Promise<void>;

/** React's `act()`, awaited: for hydration and for work that waits, on React 18 and later. */
export const actAsync = actImplementation as unknown as AsyncAct;
