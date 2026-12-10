import { SUBCLASS_IS_ONE_VALUE } from './collectionMembers';
import {
  collectionKind,
  KeyPresence,
  MAP,
  NOT_A_COLLECTION,
  SET,
  SIZE_KEY,
  SUBCLASS,
} from './collectionValues';
import { ComputedPodNode } from '../computed';
import { POD_NODE } from '../handle';
import type { PodNode } from '../node';
import { createComputedHandle, LIST_METHOD, METHOD_KINDS, rejectReadonlyWrite } from '../proxy';
import { earlierState } from '../tracking';
import { readChildValue } from '../values';

/**
 * Computed pods that hold a `Map` or a `Set`, once `enableMapsAndSets()` was called:
 * `active$.get('u1')` is a computed pod of that entry, `active$.size` and
 * `active$.has('u1')` are tracked reads that wake their reader only when they change,
 * and the iterators are tracked reads of the whole value. Nothing can be written.
 *
 * The handle of a computed pod (`createComputedHandle` in `proxy.ts`) has its four read
 * methods on a prototype shared by every computed pod, behind which a `Proxy` answers
 * any other name. The switch gives that prototype a `get` of its own and puts this
 * module's `Proxy` behind it (`enableComputedCollections`), so that a computed pod of
 * an app without the switch is what it was: `total$.get()` finds its method first,
 * passes no trap, and `ComputedPodNode` gains nothing.
 */

interface ComputedHandle {
  [POD_NODE]: ComputedPodNode<unknown>;
}

type Entries = Map<unknown, unknown>;

/** For each computed pod, the key of the pod that answers `has(key)`, by key. */
const presenceKeys = new WeakMap<PodNode<unknown>, Map<unknown, KeyPresence>>();

/** Called once by the switch: from then on every computed pod, made before or after, is answered here. */
export function enableComputedCollections(): void {
  // (The prototype is made with the first computed pod; asked for here, it is made now)
  const methods = Object.getPrototypeOf(createComputedHandle(undefined as never)) as {
    get: unknown;
  };
  if (methods.get === readComputedOrEntry) {
    // (Called again: nothing changes)
    return;
  }
  methods.get = readComputedOrEntry;
  Object.setPrototypeOf(methods, new Proxy({}, computedChildHandler));
}

/**
 * Whether the computed pod holds a `Map` or a `Set`: asked of the value it holds when
 * that is up to date, and otherwise of `peek()`, which works it out if a source changed
 * (and answers as of an earlier moment while one is read). When working it out fails,
 * nothing: the error belongs to whoever reads the pod, at the read, as for any computed
 * pod.
 */
function kindOfComputed(node: ComputedPodNode<unknown>): number {
  if (!node.isStale && earlierState === undefined) {
    return collectionKind(node.currentValue);
  }
  try {
    return collectionKind(node.peek());
  } catch {
    return NOT_A_COLLECTION;
  }
}

/**
 * `get()` of every computed pod's handle: the value, tracked, as before; and with a
 * key, for a computed pod of a `Map` (or of nothing yet, as `Map | null` is typed), the
 * computed pod of that entry. A `Set`'s members have no pod each: `get(item)` is its
 * `get()`, as on a plain pod, and any other pod ignores the argument, as it always did.
 */
function readComputedOrEntry(this: ComputedHandle, key?: unknown): unknown {
  const node = this[POD_NODE];
  if (arguments.length === 0) {
    return node.get();
  }
  let value: unknown;
  try {
    value = node.peek();
  } catch {
    // (The entry's pod meets the error when it is read, as a field's pod does)
    return getComputedEntry(node, key).handle;
  }
  const kind = collectionKind(value);
  if (kind === SUBCLASS) {
    throw new TypeError(SUBCLASS_IS_ONE_VALUE);
  }
  return kind === MAP || value == null ? getComputedEntry(node, key).handle : node.get();
}

/**
 * The computed pod of the entry `key`, kept among the parent's children under the key
 * itself, made on first access: it reads the parent and picks the entry out (as the
 * computed pod of a field, `ComputedPodNode.getChild`, picks a field out: one of a
 * string key is the very pod of the field of that name). Its `size` and `has(key)` are
 * such pods too, under the keys `readEntry` knows (`SIZE_KEY`, a `KeyPresence`). The row
 * of an entry, or of a member of a `Set`, of `<Satellite.Each>` is given this pod too.
 */
export function getComputedEntry(node: ComputedPodNode<unknown>, key: unknown): PodNode<unknown> {
  const children = (node.namedChildren ??= new Map()) as Map<unknown, PodNode<unknown>>;
  let entryNode = children.get(key);
  if (entryNode === undefined) {
    entryNode = new ComputedPodNode(
      () => readChildValue(node.get(), key as string),
      undefined,
      node,
      key as string,
    );
    children.set(key, entryNode);
  }
  return entryNode;
}

function getPresenceKey(node: PodNode<unknown>, key: unknown): KeyPresence {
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
  return presenceKey;
}

/** The reads of a computed `Map` or `Set` that are functions, by name: one each, shared. */
const COMPUTED_READS: Record<string, (this: ComputedHandle, ...readArguments: never[]) => unknown> =
  {
    __proto__: null,
    has(this: ComputedHandle, key: unknown): unknown {
      const node = this[POD_NODE];
      return getComputedEntry(node, getPresenceKey(node, key)).get();
    },
    keys(this: ComputedHandle): unknown {
      return (this[POD_NODE].get() as Entries).keys();
    },
    values(this: ComputedHandle): unknown {
      return (this[POD_NODE].get() as Entries).values();
    },
    entries(this: ComputedHandle): unknown {
      return (this[POD_NODE].get() as Entries).entries();
    },
    forEach(this: ComputedHandle, visit: never, thisArgument: unknown): void {
      (this[POD_NODE].get() as Entries).forEach(visit, thisArgument);
    },
  } as unknown as Record<string, (this: ComputedHandle, ...readArguments: never[]) => unknown>;

function iterateComputed(this: ComputedHandle): unknown {
  return (this[POD_NODE].get() as Entries)[Symbol.iterator]();
}

function rejectSubclass(): never {
  throw new TypeError(SUBCLASS_IS_ONE_VALUE);
}

/**
 * What a computed pod's handle falls back on for a name that is not one of its four
 * read methods: what `computedChildHandler` in `proxy.ts` answers (change the two
 * together), and for a computed `Map` or `Set` the members of one. Those are reads
 * only: `add`, `delete` and `clear` are no members of a computed pod, as `set` is none,
 * and a `Map`'s entries are reached with `get(key)` alone (`active$.someName` is nothing).
 */
const computedChildHandler: ProxyHandler<object> = {
  get(_target, key, computedHandle: ComputedHandle): unknown {
    const node = computedHandle[POD_NODE];
    if (typeof key === 'symbol') {
      const kind = key === Symbol.iterator ? kindOfComputed(node) : NOT_A_COLLECTION;
      return kind === MAP || kind === SET ? iterateComputed : undefined;
    }
    // A computed pod has no write method: their names are reserved, and give nothing
    if ((METHOD_KINDS[key] as number) < LIST_METHOD) {
      return undefined;
    }
    const kind = kindOfComputed(node);
    if (kind === NOT_A_COLLECTION) {
      return node.getChild(key).handle;
    }
    if (key === 'size') {
      // (An instance of a subclass is one value: its members say so, as on a plain pod)
      return kind === SUBCLASS ? rejectSubclass() : getComputedEntry(node, SIZE_KEY).get();
    }
    const read = COMPUTED_READS[key];
    return kind === SUBCLASS && read !== undefined ? rejectSubclass : read;
  },
  set: rejectReadonlyWrite,
};
