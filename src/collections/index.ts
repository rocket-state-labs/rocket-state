/**
 * `rocket-state/collections` — the switch that makes a pod of a `Map` or a `Set` a pod
 * of its entries. An entry of its own (decided 2026-12-04), so that the
 * core entry's size is the core's: an app that never imports this path ships none of
 * it. A React app that shows a `Map` or a `Set` in `<Satellite.Each>` imports the
 * switch from `rocket-state/collections/react` instead.
 */
import { entryPathStep } from './collectionPaths';
import { withEntriesFrom } from './collectionPersist';
import { enableRefCollections } from './collectionRefTrap';
import { MAP, readEntry, SET } from './collectionValues';
import { resetEntry, writeChildOrEntry } from './collectionWrites';
import { resolveCollectionProperty } from './collectionTrap';
import { enableComputedCollections } from './computedCollections';
import { kindToList } from './listedCollection';
import { setChildWriter, type PodNode } from '../node';
import { readonlyHandler, writableHandler } from '../proxy';
import { collectionHooks } from '../values';

/**
 * Makes a pod that holds a `Map` or a `Set` a pod of its entries, with the syntax of
 * Legend-State v3: `users$.get('u1').name.set('Ada')`, `users$.set('u2', user)`,
 * `users$.size`, `tags$.add('red')`, `tags$.has('red')`. Call it once, before the
 * first such pod is read; calling it again changes nothing. Until it is called a `Map`
 * and a `Set` are one value each, as a `Date` is: read with `.get()`, replaced with
 * `.set()`.
 *
 * An app that never imports it ships none of the code. A React app that lists a `Map`
 * or a `Set` in `<Satellite.Each>` imports `enableMapsAndSets` from
 * `rocket-state/collections/react` instead.
 */
export function enableMapsAndSets(): void {
  // (What the switch does is said here and not above: the comment above is what an
  // editor shows whoever calls it.)
  // Switched on by the app, so that an app that holds no `Map` in a pod carries none of
  // this: nothing of it is reachable from `pod()`. It gives the two `get` traps of every
  // pod's `Proxy` one of its own (`collectionTrap.ts`), which hands every pod that holds
  // no collection to the trap of before; puts the write of an entry in front of the
  // upward pass of every write (`writeChildOrEntry`); gives every computed pod's handle
  // a `get(key)` and the reads of a collection (`computedCollections.ts`); and lets the
  // engine read an entry (`readEntry`), reset one (`resetEntry`), find the place of one
  // in a stored value (`withEntriesFrom`) and name one in DevTools (`entryPathStep`),
  // each on the side of a branch that a plain object or list never takes; and gives the
  // trap of ref pods the members of a `Map` and a `Set` (`collectionRefTrap.ts`).
  writableHandler.get = resolveCollectionProperty;
  readonlyHandler.get = resolveCollectionProperty;
  setChildWriter(writeChildOrEntry);
  collectionHooks.readEntry = readEntry;
  collectionHooks.resetEntry = resetEntry as (entryNode: never, writeOrigin: unknown) => void;
  collectionHooks.withEntriesFrom = withEntriesFrom;
  collectionHooks.entryPathStep = entryPathStep;
  enableComputedCollections();
  enableRefCollections();
  // (Kept when `rocket-state/collections/react` put its rows there first)
  collectionHooks.renderEntryRows ??= rejectListWithoutRows;
}

/**
 * What `<Satellite.Each>` is handed to while this switch is on and the one of
 * `rocket-state/collections/react` is not: a `Map` or a `Set` has no rows to be listed
 * with, which is said here, where the list's own code would show nothing (and so is an
 * instance of a subclass, by `kindToList`; a computed pod is asked what it holds now).
 * Any other pod is the list's, as before.
 */
function rejectListWithoutRows(podNode: PodNode<unknown>): undefined {
  const kind = kindToList(podNode);
  if (kind === MAP || kind === SET) {
    throw new TypeError(
      "Rocket State: import enableMapsAndSets from 'rocket-state/collections/react' to list a Map or a Set",
    );
  }
  return undefined;
}
