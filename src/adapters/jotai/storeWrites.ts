import { isSessionOn } from '../reportedState';
import { readStoredValue } from './atomValueReader';
import type { JotaiAtom, JotaiStore } from './jotaiTypes';

/** What one call of `reportJotaiAtoms` or `reportJotaiFamily` tells the watch of its store. */
export interface WritesWatcher {
  /** The names the call gives atoms: the labels of the atoms it reports, and its `actions`. */
  namedAtoms: Map<JotaiAtom<unknown>, string>;
  /** The atoms the call reports as state. */
  reportedAtoms: Pick<ReadonlySet<JotaiAtom<unknown>>, 'has'>;
  /** Reports each atom of the call that no longer holds what was last reported of it. */
  reportChangedAtoms: () => void;
}

/** A store whose `set` is wrapped, while at least one call reports its atoms. */
interface WatchedStore {
  /** The outermost `store.set` under way while a session is on: the atom and its arguments. */
  currentWrite: [JotaiAtom<unknown>, unknown[]] | undefined;
  watchers: Set<WritesWatcher>;
  /** Puts the store's own `set` back, if the wrapper is still what the store has. */
  unwrapSet: () => void;
}

/** `store.set`, as this module calls it: with any atom and any arguments. */
type StoreSet = (this: unknown, atom: JotaiAtom<unknown>, ...writeArguments: unknown[]) => unknown;

const watchedStores = new WeakMap<JotaiStore, WatchedStore>();

/**
 * Wraps the store's `set`, once however many calls report its atoms, so that a change a
 * write makes is reported with that write as its action. React's `useSetAtom` and `useAtom`
 * look `store.set` up at every call, so they reach the wrapper also from a component that
 * rendered before it. Returns the function that describes the write under way, and the
 * function that ends this watcher's part: the last one puts the store's own `set` back.
 *
 * A store without a `set`, or one whose `set` cannot be replaced (a frozen store), is not
 * wrapped, and no write is described.
 */
export function watchStoreWrites(
  store: JotaiStore,
  watcher: WritesWatcher,
): [describeWrite: () => unknown, stopWatching: () => void] {
  const watched = watchedStores.get(store) ?? wrapStoreSet(store);
  watched?.watchers.add(watcher);

  // The action of the write the app made through `store.set`, while it is under way:
  // `{ type, args }`, the name of the atom written and what it was given. Only for a
  // change reported inside that call: the field is cleared as it returns, so nothing later
  // (an `onMount` write, a promise that settles) can be blamed on it
  const describeWrite = () => {
    if (watched?.currentWrite === undefined) {
      return undefined;
    }
    const [atom, writeArguments] = watched.currentWrite;
    let name = atom.debugLabel;
    let isReported = false;
    for (const { namedAtoms, reportedAtoms } of watched.watchers) {
      name = namedAtoms.get(atom) ?? name;
      isReported ||= reportedAtoms.has(atom);
    }
    // An atom with no name (no label of a call, no `debugLabel`) gives no action: Jotai's
    // `atom12` would name nothing, and the writes Jotai makes itself (`unwrap()` refreshing
    // as a promise settles) are of such atoms
    if (!name) {
      return undefined;
    }
    // A function (an updater) would be written as an empty tag, and the one argument of a
    // reported atom that is now its value repeats what the change shows: both are left out
    let args = writeArguments.filter((argument) => typeof argument !== 'function');
    if (
      isReported &&
      writeArguments.length === 1 &&
      Object.is(readStoredValue(store, atom), writeArguments[0])
    ) {
      args = [];
    }
    return args.length > 0 ? { type: name, args } : { type: name };
  };
  const stopWatching = () => {
    watched?.watchers.delete(watcher);
    if (watched?.watchers.size === 0) {
      watchedStores.delete(store);
      watched.unwrapSet();
    }
  };
  return [describeWrite, stopWatching];
}

function wrapStoreSet(store: JotaiStore): WatchedStore | undefined {
  const originalSet = store.set as StoreSet | undefined;
  if (typeof originalSet !== 'function') {
    return undefined;
  }
  const hadOwnSet = Object.prototype.hasOwnProperty.call(store, 'set');

  function setWatched(this: unknown, atom: JotaiAtom<unknown>, ...writeArguments: unknown[]) {
    // A write inside another (one a listener makes, or a write function that calls
    // `store.set`) is part of the outer one. With no session on, nothing is noted; and
    // once no call watches, a wrapper another library put on top of this one keeps it
    if (watched.currentWrite !== undefined || watched.watchers.size === 0 || !isSessionOn()) {
      return originalSet!.call(this, atom, ...writeArguments);
    }
    watched.currentWrite = [atom, writeArguments];
    try {
      return originalSet!.call(this, atom, ...writeArguments);
    } catch (error) {
      // What a write that threw had changed is told to the listeners at once from Jotai
      // 2.9.0 on; before, at the next write (which would then name it), or from 2.7.0
      // never: so it is looked for now, and reported as this one's
      for (const watcher of watched.watchers) {
        watcher.reportChangedAtoms();
      }
      throw error;
    } finally {
      watched.currentWrite = undefined;
    }
  }

  const watched: WatchedStore = {
    currentWrite: undefined,
    watchers: new Set(),
    unwrapSet() {
      // (A wrapper another library put on top since stays, and this one under it only
      // passes writes on)
      if (store.set !== setWatched) {
        return;
      }
      try {
        if (hadOwnSet) {
          store.set = originalSet;
        } else {
          delete store.set;
        }
      } catch {
        // (A store the app froze since: the wrapper stays, and only passes writes on)
      }
    },
  };
  try {
    store.set = setWatched;
  } catch {
    // (A frozen store, in a module's strict mode: its `set` stays as it is)
  }
  if (store.set !== setWatched) {
    return undefined;
  }
  watchedStores.set(store, watched);
  return watched;
}
