import { noteKeysWritten } from './collectionKeys';
import { findEntryNode, isMapNode, markMapNode, refreshSizeAndPresence } from './collectionNodes';
import {
  collectionKind,
  copyCollection,
  ENTRY_GONE,
  MAP,
  SET,
  writeIntoCollection,
} from './collectionValues';
import {
  applyChildValue,
  applyValueFromParent,
  notifySubscribers,
  registerAndReportRoot,
  type PodNode,
} from '../node';
import type { Origin } from '../origin';
import { readInitialValue } from '../registry';
import { beginLaunch, claimCopy, copyEpoch, endLaunch } from '../tracking';

/**
 * How an entry of a `Map` or a member of a `Set` is written, once `enableMapsAndSets()`
 * was called: a write of an entry goes up through the collection's node like a write
 * of a field, through `writeChildOrEntry` below (the nodes are in `collectionNodes.ts`).
 */

/**
 * The upward pass once `enableMapsAndSets()` was called (`setChildWriter`): a node that
 * holds a `Map` or a `Set` takes the entry here, and every other node is written by
 * `applyChildValue`, as before. It is `applyChildValue` for a collection: the copy the
 * engine owns (`copiedIn`) takes the entry in place, any other is copied first (the
 * app's own `Map` is never changed), the ancestors are written next, and only then is
 * anything stored. The `size` and the `has` of the key written are kept in step.
 */
export function writeChildOrEntry(
  node: PodNode<unknown>,
  childKey: string | number,
  childValue: unknown,
  isDirectChild: boolean,
): void {
  const valueBefore = node.currentValue;
  const kind = collectionKind(valueBefore);
  const isNewMap = valueBefore == null && isMapNode(node);
  if (kind !== MAP && kind !== SET && !isNewMap) {
    applyChildValue(node, childKey, childValue, isDirectChild);
    return;
  }
  let nextValue = valueBefore as Map<unknown, unknown> | Set<unknown>;
  let copiedIn = copyEpoch;
  if (node.copiedIn !== copiedIn || isNewMap) {
    nextValue = copyCollection(valueBefore);
    copiedIn = claimCopy();
  }
  // (Read before the write: a copy of the engine's own takes it in place)
  const sizeBefore = isNewMap ? 0 : nextValue.size;
  writeIntoCollection(nextValue, childKey, childValue);
  if (node.parent !== undefined) {
    writeChildOrEntry(node.parent, node.keyInParent, nextValue, false);
  }
  // One entry written: a key arrived or left exactly when the size changed. Noted for
  // the lists of rows that show the keys before anyone is told (`readKeysVersion`)
  if (nextValue !== valueBefore || nextValue.size !== sizeBefore) {
    noteKeysWritten(node, valueBefore, nextValue, nextValue.size !== sizeBefore);
  }
  node.currentValue = nextValue;
  node.copiedIn = copiedIn;
  node.version += 1;
  if (isDirectChild) {
    node.shallowVersion += 1;
  }
  notifySubscribers(node);
  refreshSizeAndPresence(node, childKey);
  if (node.parent === undefined) {
    registerAndReportRoot(node, valueBefore);
  }
}

/**
 * Writes the entry `key` of the collection `node` holds (`ENTRY_GONE` takes it out; a
 * `Set` takes `key` in) as one launch, and gives the entry's node its new value. A
 * write that changes nothing changes nothing: no copy, no reader woken.
 */
export function writeEntry(
  node: PodNode<unknown>,
  key: unknown,
  value: unknown,
  writeOrigin: Origin | undefined,
): void {
  const collection = node.currentValue as Map<unknown, unknown> | null | undefined;
  const isThere = collection?.has(key) === true;
  // (A member of a `Set` that is there already is there: a `Set` has no value to compare)
  const isUnchanged =
    value === ENTRY_GONE
      ? !isThere
      : isThere && (collectionKind(collection) === SET || Object.is(collection?.get(key), value));
  if (isUnchanged) {
    return;
  }
  if (collection == null) {
    // An entry written while the pod holds nothing: the pod is to hold a `Map`
    markMapNode(node);
  }
  const outerOrigin = beginLaunch(writeOrigin);
  try {
    // (Asked for before the write: a write of a key no pod was asked for makes none)
    const entryNode = findEntryNode(node, key);
    writeChildOrEntry(node, key as string, value, true);
    if (entryNode !== undefined) {
      applyValueFromParent(entryNode, node.currentValue);
    }
  } finally {
    endLaunch(outerOrigin);
  }
}

/**
 * `entry$.reset()`: the entry goes back to what the `Map` the pod was created with has
 * under its key, or leaves when that had none. An entry of a `Set`, or of a pod that
 * holds no `Map` now, has no place to put back: nothing is written (as for a field of
 * `null`), and the mark of the reset stays.
 */
export function resetEntry(entryNode: PodNode<unknown>, writeOrigin: unknown): void {
  const mapNode = entryNode.parent as PodNode<unknown>;
  if (collectionKind(mapNode.currentValue) !== MAP) {
    return;
  }
  const key = entryNode.keyInParent;
  const initialValue = readInitialValue(mapNode) as Map<unknown, unknown> | null;
  const wasThere = collectionKind(initialValue) === MAP && initialValue?.has(key) === true;
  writeEntry(mapNode, key, wasThere ? initialValue?.get(key) : ENTRY_GONE, writeOrigin as Origin);
}

/** `clear()`: an empty collection of the same kind, written as the whole value. */
export function clearCollection(node: PodNode<unknown>, writeOrigin: Origin | undefined): void {
  const collection = node.currentValue as Map<unknown, unknown>;
  if (collection.size > 0) {
    node.replaceValue(collectionKind(collection) === SET ? new Set() : new Map(), writeOrigin);
  }
}
