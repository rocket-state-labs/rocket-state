import {
  collectionKind,
  ENTRY_GONE,
  MAP,
  NOT_A_COLLECTION,
  SET,
  SUBCLASS,
} from './collectionValues';
import { getEntry, getPresenceNode } from './collectionNodes';
import { clearCollection, writeEntry } from './collectionWrites';
import { getPodNode } from '../handle';
import type { PodNode } from '../node';
import { Origin } from '../origin';
import { getHandle, getReadonlyHandle } from '../proxy';
import { earlierState } from '../tracking';

/**
 * What the names of a `Map` or a `Set` do on its pod (`collectionTrap.ts`). One shared
 * function per name serves every pod, as the methods of every pod do in `proxy.ts`.
 */

export const SUBCLASS_IS_ONE_VALUE =
  'Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)';

/**
 * Each takes the pod's node, the pod it was called on (its read-only view gives
 * read-only entry pods), the number of arguments it was given, and those.
 */
type Member = (
  node: PodNode<unknown>,
  pod$: object,
  argumentCount: number,
  first: unknown,
  second: unknown,
  third: unknown,
) => unknown;

type Entries = Map<unknown, unknown>;

/** The values a collection's pod hands out are its value's: `get()` is the tracked read of the whole. */
function readWhole(node: PodNode<unknown>): Entries {
  return node.get() as Entries;
}

/** The same, untracked: what a ref pod's reads hand out (`collectionRefTrap.ts`). */
function peekWhole(node: PodNode<unknown>): Entries {
  return node.peek() as Entries;
}

/**
 * The value a read is about: what the pod holds, or, while a read answers as of an
 * earlier moment (`earlierState`), what it held then. Whether a pod is the pod of a
 * `Map` is a matter of that value, as whether `push` is a list's method is.
 */
export function valueReadAbout(node: PodNode<unknown>): unknown {
  return earlierState === undefined ? node.currentValue : node.peek();
}

/**
 * Whether `set(first, second)` writes the entry `first` or the whole value. It is the
 * whole value when there is no second argument, or an `origin(...)`; and when the
 * second is `undefined` and the first is not a key the pod could mean (a collection, a
 * function, nothing): generic code passes an origin it may not have, `set(value,
 * maybeOrigin)`. A `Set` and a subclass have no entry to write: they say so.
 */
function isEntryWrite(
  kind: number,
  argumentCount: number,
  first: unknown,
  second: unknown,
): boolean {
  if (argumentCount < 2 || second instanceof Origin) {
    return false;
  }
  if (second === undefined) {
    return (
      kind === MAP &&
      typeof first !== 'function' &&
      first != null &&
      collectionKind(first) === NOT_A_COLLECTION
    );
  }
  if (kind === SET) {
    throw new TypeError('Rocket State: a Set has no entries: use add(item) and delete(item)');
  }
  if (kind !== MAP && kind !== NOT_A_COLLECTION) {
    throw new TypeError(SUBCLASS_IS_ONE_VALUE);
  }
  return true;
}

const MEMBERS: Record<string, Member> = {
  get(node, pod$, argumentCount, key) {
    const kind = collectionKind(valueReadAbout(node));
    // (A `Set`'s members have no pod each: `get(item)` is its `get()`, as in Legend-State)
    if (argumentCount === 0 || kind === SET) {
      return node.get();
    }
    if (kind === SUBCLASS) {
      throw new TypeError(SUBCLASS_IS_ONE_VALUE);
    }
    const entryNode = getEntry(node, key);
    return pod$ === node.readonlyHandle ? getReadonlyHandle(entryNode) : getHandle(entryNode);
  },
  set(node, pod$, argumentCount, first, second, third) {
    if (isEntryWrite(collectionKind(node.currentValue), argumentCount, first, second)) {
      writeEntry(node, first, second, third as Origin | undefined);
      // (The pod itself, as `Map.prototype.set` returns the map: `.set(a, 1).set(b, 2)`)
      return pod$;
    }
    return node.set(first, second as Origin | undefined);
  },
  has: (node, _pod$, _count, key) => getPresenceNode(node, key).get(),
  keys: (node) => readWhole(node).keys(),
  values: (node) => readWhole(node).values(),
  entries: (node) => readWhole(node).entries(),
  forEach(node, _pod$, _count, visit, thisArgument) {
    readWhole(node).forEach(visit as () => void, thisArgument);
  },
  iterate: (node) => readWhole(node)[Symbol.iterator](),
  add(node, pod$, _count, item, writeOrigin) {
    writeEntry(node, item, item, writeOrigin as Origin | undefined);
    return pod$;
  },
  delete(node, _pod$, _count, key, writeOrigin) {
    const wasThere = (node.currentValue as Entries).has(key);
    writeEntry(node, key, ENTRY_GONE, writeOrigin as Origin | undefined);
    return wasThere;
  },
  clear(node, _pod$, _count, writeOrigin) {
    clearCollection(node, writeOrigin as Origin | undefined);
  },
  // The reads of a ref pod, which never make it a dependency
  refHas: (node, _pod$, _count, key) => (valueReadAbout(node) as Entries).has(key),
  refKeys: (node) => peekWhole(node).keys(),
  refValues: (node) => peekWhole(node).values(),
  refEntries: (node) => peekWhole(node).entries(),
  refForEach(node, _pod$, _count, visit, thisArgument) {
    peekWhole(node).forEach(visit as () => void, thisArgument);
  },
  refIterate: (node) => peekWhole(node)[Symbol.iterator](),
};

/** What every name of a subclass's pod but `get` and `set` does: say why it cannot. */
function rejectSubclass(): never {
  throw new TypeError(SUBCLASS_IS_ONE_VALUE);
}

/** The node whose member was asked for last (as `methodNode` in `proxy.ts`). */
let memberNode: PodNode<unknown> | undefined;

const memberFunctions: Record<string, unknown> = {};

/** The shared function of `name`, with `node` noted for its call, which then needs no second trip through the trap. */
export function memberFunction(node: PodNode<unknown>, name: string): unknown {
  memberNode = node;
  if (collectionKind(valueReadAbout(node)) === SUBCLASS && name !== 'get' && name !== 'set') {
    return rejectSubclass;
  }
  return (memberFunctions[name] ??= createMemberFunction(MEMBERS[name] as Member));
}

function createMemberFunction(member: Member): unknown {
  return function (
    this: object | undefined,
    first: unknown,
    second: unknown,
    third: unknown,
  ): unknown {
    const node = memberNode;
    // Let go of right away: a pod nobody holds any more is not to be kept alive from here
    memberNode = undefined;
    // (Called on another pod than it was asked of, or kept and called later: the pod is asked)
    const isNodeOfPod =
      this !== undefined && (node?.handle === this || node?.readonlyHandle === this);
    const podNode = (isNodeOfPod ? node : getPodNode(this as object)) as PodNode<unknown>;
    return member(podNode, this as object, arguments.length, first, second, third);
  };
}
