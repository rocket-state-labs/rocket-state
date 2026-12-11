import { createAtomValueReader, type AtomValueReader } from './atomValueReader';
import type { JotaiAtom, JotaiStore } from './jotaiTypes';

/**
 * Whether a value is a Jotai atom. Every atom `atom()` makes, on every release from 2.0.0
 * (and so every atom of `jotai/utils`, `splitAtom`'s items among them), has a `read`
 * function and a `toString` function of its own, which gives its key: `atom` and a number
 * (`atom12`, or `atom12:todo` with a `debugLabel` in development). An object of the app
 * would need all three to be taken for an atom.
 */
export function isAtom(value: unknown): value is JotaiAtom<unknown> {
  return (
    typeof (value as Partial<JotaiAtom<unknown>> | null)?.read === 'function' &&
    Object.prototype.hasOwnProperty.call(value, 'toString') &&
    /^atom\d/.test(String(value))
  );
}

/** An object written as `{ ... }` or made by `Object.create(null)`: not a class's, not a `Map`. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * The value with each atom it holds replaced by `readAtom(atom)`: the value itself when it
 * is an atom, an item of a list, a property of a plain object. Nothing deeper is looked
 * at, so that a large value costs one walk of its first level per report. A value that
 * holds no atom there is handed back as it is.
 */
function replaceHeldAtoms(value: unknown, readAtom: (atom: JotaiAtom<unknown>) => unknown) {
  const readIfAtom = (item: unknown) => (isAtom(item) ? readAtom(item) : item);
  if (isAtom(value)) {
    return readAtom(value);
  }
  if (Array.isArray(value)) {
    return value.some(isAtom) ? value.map(readIfAtom) : value;
  }
  if (!isPlainObject(value) || !Object.values(value).some(isAtom)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, property]) => [key, readIfAtom(property)]),
  );
}

/**
 * Subscribes to an atom the app did not list, whose `onMount` and `onUnmount` run when a
 * report finds it or no longer does, at a time the app did not choose: what they throw is
 * not handed on. An atom whose `onMount` threw is mounted all the same, and subscribing
 * again hands back the function that ends it (see `reportJotaiAtom`).
 */
function subscribeQuietly(store: JotaiStore, atom: JotaiAtom<unknown>, listener: () => void) {
  const trySubscribe = () => {
    try {
      return store.sub(atom, listener);
    } catch {
      return undefined;
    }
  };
  const unsubscribe = trySubscribe() ?? trySubscribe();
  return () => {
    try {
      unsubscribe?.();
    } catch {
      // (Not handed on, as above)
    }
  };
}

/** Reads one reported atom, and the atoms its value holds. */
export interface ReportedAtomReader extends AtomValueReader {
  /** Unsubscribes from every atom the value was found to hold. */
  stopWatchingHeldAtoms: () => void;
}

/**
 * Makes the reader of one reported atom: what `createAtomValueReader` reads, with each
 * atom the value holds (`replaceHeldAtoms`) read in its place, as the reported atom is.
 *
 * The atom that holds them does not change when one of them is written, so each atom a
 * read finds is subscribed to, which mounts it, and `onHeldAtomChange` is called when it
 * may have changed; one a read no longer finds is unsubscribed from.
 */
export function createReportedAtomReader(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  onSettled: () => void,
  onHeldAtomChange: () => void,
): ReportedAtomReader {
  const reader = createAtomValueReader(store, atom, onSettled);
  const heldAtoms = new Map<JotaiAtom<unknown>, [AtomValueReader, () => void]>();
  // `true` while a read subscribes: what mounting writes is read by that read after it
  // subscribes, so a listener woken meanwhile is told of no change (and reports nothing
  // from inside the report under way)
  let isReading = false;

  const readValue = () => {
    const atomsFound = new Set<JotaiAtom<unknown>>();
    isReading = true;
    try {
      const value = replaceHeldAtoms(reader.readValue(), (heldAtom) => {
        atomsFound.add(heldAtom);
        let held = heldAtoms.get(heldAtom);
        if (held === undefined) {
          held = [
            createAtomValueReader(store, heldAtom, onSettled),
            subscribeQuietly(store, heldAtom, onHeldAtomChange),
          ];
          heldAtoms.set(heldAtom, held);
        }
        return held[0].readValue();
      });
      for (const [heldAtom, [, unsubscribe]] of heldAtoms) {
        if (!atomsFound.has(heldAtom)) {
          heldAtoms.delete(heldAtom);
          unsubscribe();
        }
      }
      return value;
    } finally {
      isReading = false;
    }
  };
  const hasChanged = () => {
    if (isReading) {
      return false;
    }
    if (reader.hasChanged()) {
      return true;
    }
    for (const [heldReader] of heldAtoms.values()) {
      if (heldReader.hasChanged()) {
        return true;
      }
    }
    return false;
  };
  const stopWatchingHeldAtoms = () => {
    heldAtoms.forEach(([, unsubscribe]) => unsubscribe());
    heldAtoms.clear();
  };
  return { readValue, hasChanged, stopWatchingHeldAtoms };
}
