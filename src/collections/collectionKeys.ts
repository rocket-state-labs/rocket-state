import { collectionKind, MAP, SET } from './collectionValues';
import type { PodNode } from '../node';

/**
 * How often the keys of the collection a node holds have changed: a key arrived or left,
 * or the keys are in another order. A row list of `<Satellite.Each>` over a `Map` or a
 * `Set` renders when they change, and otherwise leaves its rows to render by themselves
 * (2026-12-04). The node's `shallowVersion` cannot say it: every write of an entry moves
 * it on, also one that only changes a value.
 *
 * Kept in a map, not in a field of every node (two fields more on `PodNode` once made
 * creating a pod a sixth slower), and only for a node a row list has asked about. One
 * entry written is counted as it is written (`noteKeysWritten`); a whole new value is
 * compared with the keys seen, once, when the count is next read (`readKeysVersion`).
 */
class KeyOrder {
  /** The value the count is up to date with (it may be `null`, or anything without keys). */
  keysSeenIn: unknown;
  keyChanges: number;

  constructor(keysSeenIn: unknown) {
    this.keysSeenIn = keysSeenIn;
    this.keyChanges = 0;
  }
}

const keyOrders = new WeakMap<PodNode<unknown>, KeyOrder>();

/**
 * The number of times the keys of what `node` holds have changed since a row list first
 * asked. A value that is no `Map` or `Set` has no keys, but a list (an array) and
 * anything that is no collection count as other keys than `null` and than a collection:
 * a row list that holds one must hand the pod over to the list's rows (see
 * `useEntryRows`).
 */
export function readKeysVersion(node: PodNode<unknown>): number {
  const value = node.currentValue;
  const keyOrder = keyOrders.get(node);
  if (keyOrder === undefined) {
    keyOrders.set(node, new KeyOrder(value));
    return 0;
  }
  if (keyOrder.keysSeenIn !== value) {
    // A whole new value, given since the count was last read: its keys are compared
    // with those seen, once (a write of one entry keeps the count up to date itself)
    if (!haveSameKeys(keyOrder.keysSeenIn, value)) {
      keyOrder.keyChanges += 1;
    }
    keyOrder.keysSeenIn = value;
  }
  return keyOrder.keyChanges;
}

/**
 * After one entry of the collection `node` holds was written (`writeChildOrEntry`): the
 * count follows the value, and moves on when the key arrived or left. A count that is
 * not up to date with the value before is left as it is: its next read compares.
 */
export function noteKeysWritten(
  node: PodNode<unknown>,
  valueBefore: unknown,
  nextValue: unknown,
  hasKeyArrivedOrLeft: boolean,
): void {
  const keyOrder = keyOrders.get(node);
  if (keyOrder !== undefined && keyOrder.keysSeenIn === valueBefore) {
    keyOrder.keysSeenIn = nextValue;
    if (hasKeyArrivedOrLeft) {
      keyOrder.keyChanges += 1;
    }
  }
}

/** A list is told apart from everything else that has no keys (`readKeysVersion`). */
const LIST = -1;

function readKeyKind(value: unknown): number {
  return Array.isArray(value) ? LIST : collectionKind(value);
}

/** `true` when both are collections of one kind with the same keys in the same order, or both have none. */
function haveSameKeys(valueBefore: unknown, value: unknown): boolean {
  const kind = readKeyKind(valueBefore);
  if (kind !== readKeyKind(value)) {
    return false;
  }
  if (kind !== MAP && kind !== SET) {
    return true;
  }
  const keysBefore = valueBefore as ReadonlySet<unknown>;
  const keys = value as ReadonlySet<unknown>;
  if (keysBefore.size !== keys.size) {
    return false;
  }
  // (`keys()` of a `Map` gives its keys, of a `Set` its members)
  const keyIterator = keys.keys();
  for (const keyBefore of keysBefore.keys()) {
    if (!Object.is(keyBefore, keyIterator.next().value)) {
      return false;
    }
  }
  return true;
}
