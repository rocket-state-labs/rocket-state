import type { JotaiAtom, JotaiStore } from './reportJotaiAtoms';

/** Something to wait for, told apart as Jotai tells it apart: it has a `then` method. */
function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === 'function';
}

/**
 * Makes the function that reads what one atom holds, as the MCP server is shown it.
 *
 * An async atom holds a promise, and the store does not announce when the promise
 * settles. So while it is pending the atom is read as `undefined` (as Jotai's `unwrap()`
 * reads it), `onSettled` is called once it settles, and from then on the atom is read as
 * the value it resolved to, or the reason it was rejected with. An atom whose read
 * throws is read as what it threw: the server shows the error where the value would be.
 */
export function createAtomValueReader(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  onSettled: () => void,
): () => unknown {
  // The promise the atom held when it was last read, and what it settled to
  let promiseRead: PromiseLike<unknown> | undefined;
  let settlement: { outcome: unknown } | undefined;

  function settle(promise: PromiseLike<unknown>, outcome: unknown): void {
    // A promise the atom no longer holds is not its state
    if (promise !== promiseRead) {
      return;
    }
    settlement = { outcome };
    onSettled();
  }

  function waitFor(promise: PromiseLike<unknown>): void {
    promiseRead = promise;
    settlement = undefined;
    // A rejection is handled here as a resolution is, so none is left unhandled
    promise.then(
      (resolvedValue) => settle(promise, resolvedValue),
      (reason) => settle(promise, reason),
    );
  }

  return () => {
    let value: unknown;
    try {
      value = store.get(atom);
    } catch (error) {
      return error;
    }
    if (!isPromiseLike(value)) {
      promiseRead = undefined;
      return value;
    }
    if (value !== promiseRead) {
      waitFor(value);
    }
    return settlement?.outcome;
  };
}
