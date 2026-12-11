import type { JotaiAtom, JotaiStore } from './jotaiTypes';

/** What the store holds for an atom, or what its read threw, as it is: no promise is waited for. */
export function readStoredValue(store: JotaiStore, atom: JotaiAtom<unknown>): unknown {
  try {
    return store.get(atom);
  } catch (error) {
    return error;
  }
}

/** Reads one atom as the MCP server is shown it. */
export interface AtomValueReader {
  /** What the atom holds, as it is reported. */
  readValue: () => unknown;
  /** `true` when the store holds something else for the atom than at the last `readValue()`. */
  hasChanged: () => boolean;
}

/**
 * Makes the reader of one atom.
 *
 * An async atom holds a promise, and the store does not announce when the promise
 * settles. So while it is pending the atom is read as the promise (which the server
 * shows as `{ __type: 'Promise' }`, with the `status` Jotai 2.0.0 to 2.8.4 write on it),
 * `onSettled` is called once it settles, and from then on the atom is read as the value
 * it resolved to, or as `{ promiseRejectedWith: reason }` when it was rejected: the reason
 * alone could not be told from an atom whose value is an `Error`. An atom whose read
 * throws is read as what it threw.
 */
export function createAtomValueReader(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  onSettled: () => void,
): AtomValueReader {
  // What the store held at the last read (at first an object no store holds), the
  // promise among it, and how that promise is read: itself while it is pending
  let storedValueRead: unknown = {};
  let promiseRead: PromiseLike<unknown> | undefined;
  let outcome: unknown;

  const readValue = () => {
    const value = readStoredValue(store, atom) as PromiseLike<unknown> | null | undefined;
    storedValueRead = value;
    // Something to wait for is told apart as Jotai tells it apart: it has a `then` method.
    // (Typed as a promise for that question alone, which can be asked of any value)
    if (typeof value?.then !== 'function') {
      promiseRead = undefined;
      return value;
    }
    if (value !== promiseRead) {
      promiseRead = value;
      outcome = value;
      const settle = (settledTo: unknown) => {
        // A promise the atom no longer holds is not its state
        if (value === promiseRead) {
          outcome = settledTo;
          onSettled();
        }
      };
      // A rejection is handled here as a resolution is, so none is left unhandled
      value.then(settle, (reason: unknown) => settle({ promiseRejectedWith: reason }));
    }
    return outcome;
  };
  const hasChanged = () => !Object.is(readStoredValue(store, atom), storedValueRead);
  return { readValue, hasChanged };
}
