import { KeyPresence, readEntry, SIZE_KEY } from './collectionValues';
import { applyValueFromParent, PodNode } from '../node';

/**
 * The nodes of a pod that holds a `Map` or a `Set`, once `enableMapsAndSets()` was
 * called. The node of an entry is a child of the collection's node, kept among its
 * `namedChildren`, so the downward pass of a whole new `Map` reaches it as it reaches a
 * field (`readChildValue` asks `readEntry` with the node's `keyInParent`, the entry's
 * own key: `1` is not `'1'`, an object is a key). So are the node of the `size` and the
 * nodes that answer `has(key)`, under keys of this package's own, which no `Map` can have.
 *
 * Kept under the entry's key when that is a string or a number, and under a stand-in of
 * this module's own (`{}`) when it is anything else (2026-12-04): the engine reads the
 * names of a node's children as positions when the node comes to hold a list that
 * resizes (`adoptItemNodes` asks `toItemIndex`, which makes a number of each), and a
 * symbol throws there, an object is asked its `valueOf` (one without a prototype
 * throws), and `10n` reads as the position 10. A fix there would cost every list.
 */

/** Nodes that hold, or are to hold, a `Map`: one written while it is `null` becomes a `Map`. */
const mapNodes = new WeakSet<PodNode<unknown>>();

/** For each collection's node, the key of the node that answers `has(key)`, by key. */
const presenceKeys = new WeakMap<PodNode<unknown>, Map<unknown, KeyPresence>>();

/** For each collection's node, the stand-in its entry's node is kept under, by key (see above). */
const entryStandIns = new WeakMap<PodNode<unknown>, Map<unknown, object>>();

export function isMapNode(node: PodNode<unknown>): boolean {
  return mapNodes.has(node);
}

export function markMapNode(node: PodNode<unknown>): void {
  mapNodes.add(node);
}

/** The node of the entry `key` of the collection `node` holds, or `undefined` when none was made. */
export function findEntryNode(node: PodNode<unknown>, key: unknown): PodNode<unknown> | undefined {
  const name =
    typeof key === 'string' || typeof key === 'number' ? key : entryStandIns.get(node)?.get(key);
  // (No stand-in: no node was made. `undefined` is no name: that key has a stand-in too)
  return (node.namedChildren as Map<unknown, PodNode<unknown>> | undefined)?.get(name);
}

/** The node of the entry `key` of the `Map` `node` holds: the same node every time. */
export function getEntry(node: PodNode<unknown>, key: unknown): PodNode<unknown> {
  const entryNode = findEntryNode(node, key);
  if (entryNode !== undefined) {
    return entryNode;
  }
  // (Asked of a pod that holds nothing yet, it is the pod of a `Map` to come)
  markMapNode(node);
  return getChildNode(node, key);
}

/**
 * The node of the entry, or the member, `key` among the children of `node`, made the
 * first time. (The rows of `<Satellite.Each>` take an entry's or a member's node here:
 * `node` holds a collection then, and is not to be noted as a `Map` to come, as
 * `getEntry` notes it)
 */
export function getChildNode(node: PodNode<unknown>, key: unknown): PodNode<unknown> {
  if (typeof key === 'string' || typeof key === 'number') {
    return getNodeUnder(node, key, key);
  }
  let standIns = entryStandIns.get(node);
  if (standIns === undefined) {
    standIns = new Map();
    entryStandIns.set(node, standIns);
  }
  let standIn = standIns.get(key);
  if (standIn === undefined) {
    standIn = {};
    standIns.set(key, standIn);
  }
  return getNodeUnder(node, standIn, key);
}

/** The child of `node` kept under `name`, which reads `key` in the collection, made the first time. */
function getNodeUnder(node: PodNode<unknown>, name: unknown, key: unknown): PodNode<unknown> {
  const children = (node.namedChildren ??= new Map()) as Map<unknown, PodNode<unknown>>;
  let childNode = children.get(name);
  if (childNode === undefined) {
    // (An entry's key is any value a `Map` takes: the node keeps it as it is)
    childNode = new PodNode(readEntry(node.currentValue, key), node, key as string, undefined);
    children.set(name, childNode);
  }
  return childNode;
}

/** The node of the collection's `size`: read like a list's `length`, woken only when it changes. */
export function getSizeNode(node: PodNode<unknown>): PodNode<unknown> {
  return getNodeUnder(node, SIZE_KEY, SIZE_KEY);
}

/** The node that says whether `key` is in the collection: woken only when the key arrives or leaves. */
export function getPresenceNode(node: PodNode<unknown>, key: unknown): PodNode<unknown> {
  let keys = presenceKeys.get(node);
  if (keys === undefined) {
    keys = new Map();
    presenceKeys.set(node, keys);
  }
  let presenceKey = keys.get(key);
  if (presenceKey === undefined) {
    presenceKey = new KeyPresence(key);
    keys.set(key, presenceKey);
  }
  return getNodeUnder(node, presenceKey, presenceKey);
}

/**
 * After the entry `key` of the collection `node` holds was written: the `size`, and
 * whether `key` is there, are brought up to date (each wakes its readers only when it
 * changed). A whole new value brings them up to date in the downward pass instead.
 */
export function refreshSizeAndPresence(node: PodNode<unknown>, key: unknown): void {
  const children = node.namedChildren as Map<unknown, PodNode<unknown>> | undefined;
  if (children === undefined) {
    return;
  }
  const sizeNode = children.get(SIZE_KEY);
  if (sizeNode !== undefined) {
    applyValueFromParent(sizeNode, node.currentValue);
  }
  const presenceKey = presenceKeys.get(node)?.get(key);
  const presenceNode = presenceKey && children.get(presenceKey);
  if (presenceNode !== undefined) {
    applyValueFromParent(presenceNode, node.currentValue);
  }
}
