/**
 * For an error thrown by a reaction to a write the library made on its own, later:
 * a stored value arrived, a request settled. Nobody called that write, so there is
 * no caller to throw to. Thrown where it stands, the error would stop the work it
 * interrupts half done (a pod that never finishes loading, a request that never
 * starts) and, in Node, end the process as a rejection nobody handled.
 *
 * It is reported instead, the way the platform reports an error that no code
 * caught: through `reportError` where there is one (browsers: the `error` event of
 * the window, which error trackers listen to), and on the console elsewhere.
 */
export function reportUncaughtError(error: unknown): void {
  const reportError = (globalThis as { reportError?: (error: unknown) => void }).reportError;
  if (typeof reportError === 'function') {
    reportError(error);
  } else {
    console.error(error);
  }
}
