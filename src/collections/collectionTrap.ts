import { memberFunction, SUBCLASS_IS_ONE_VALUE } from './collectionMembers';
import { collectionKind, MAP, NOT_A_COLLECTION, SET, SUBCLASS } from './collectionValues';
import { getSizeNode } from './collectionNodes';
import { POD_NODE } from '../handle';
import type { PodNode } from '../node';
import {
  getHandle,
  getReadonlyHandle,
  LIST_METHOD,
  METHOD_KINDS,
  READ_METHOD,
  resolveProperty,
  sharedMethodFor,
  type PodHandler,
} from '../proxy';
import { activeSubscriber, earlierState } from '../tracking';

/** What a name means on a pod that holds a `Map` or a `Set` (also for a ref pod's, `collectionRefTrap.ts`). */
export const ENTRY_READ = 1;
/** `set`: an entry, or the whole value (see `isEntryWrite`). */
export const SET_OR_ENTRY = 2;
export const READ = 3;
export const SIZE = 4;
const WRITE = 5;
/** `add`: a `Set`'s only. */
export const ADD = 6;

/**
 * The names a `Map` or a `Set` answers on its pod. On a pod of anything else they are
 * what they always were: a field of a plain object called `size`, `has` or `values`
 * has its child pod, switch or no switch.
 */
export const COLLECTION_MEMBERS = {
  __proto__: null,
  get: ENTRY_READ,
  set: SET_OR_ENTRY,
  has: READ,
  keys: READ,
  values: READ,
  entries: READ,
  forEach: READ,
  size: SIZE,
  delete: WRITE,
  clear: WRITE,
  add: ADD,
} as unknown as Record<string, number | undefined>;

/**
 * The `get` trap of both handlers once `enableMapsAndSets()` was called. A pod that
 * holds a `Map` or a `Set` is answered by `resolveCollectionMember`; every other pod as
 * `resolveProperty` in `proxy.ts` answers it, whose body is copied in line below
 * (change the two together). Calling it instead (`resolveProperty.call`) made every
 * read through a trap of an app with the switch about 13% slower than without it; in
 * line, 2 to 4% (a read of `constructor` more per trap).
 *
 * Two names of a pod that holds nothing yet (`null`, `undefined`) are answered here
 * too: a `Map | null` pod reaches its entries with `get(key)` and `set(key, value)`.
 *
 * While a read answers as of an earlier moment (`earlierState`), whether the pod is the
 * pod of a `Map` is a matter of what it held then, as whether `push` is a list's method
 * is in `resolveProperty`: its members then answer from the value of then too.
 */
export function resolveCollectionProperty(
  this: PodHandler,
  node: PodNode<unknown>,
  key: string | symbol,
): unknown {
  const value = earlierState === undefined ? node.currentValue : node.peek();
  // (A plain object or a list first, as `isTraversable` asks: nearly every pod)
  const constructor =
    typeof value === 'object' && value !== null
      ? (value as { constructor?: unknown }).constructor
      : undefined;
  const kind =
    constructor === Object || constructor === Array ? NOT_A_COLLECTION : collectionKind(value);
  if (kind !== NOT_A_COLLECTION) {
    return resolveCollectionMember(this, node, key, kind);
  }
  if (value == null && (key === 'get' || (key === 'set' && !this.isReadonlyView))) {
    return memberFunction(node, key);
  }

  // `resolveProperty`, in line
  if (typeof key === 'symbol') {
    return key === POD_NODE ? node : undefined;
  }
  const methodKind = METHOD_KINDS[key];
  // (`value` is the value of then already, which `resolveProperty` asks for here)
  if (
    methodKind !== undefined &&
    (methodKind !== LIST_METHOD || Array.isArray(value) || value == null)
  ) {
    if (methodKind !== READ_METHOD && this.isReadonlyView) {
      return undefined;
    }
    return sharedMethodFor(node, key);
  }
  if (key === 'isHydrated' && node.isHydrated !== undefined) {
    return node.isHydrated;
  }
  const isList = Array.isArray(node.currentValue);
  if (isList && key !== 'length' && activeSubscriber !== undefined) {
    // `list$[2]` makes whoever is recording depend on the list's `length` too
    node.getChild('length').get();
  }
  const childNode = node.getChild(key);
  return this.isReadonlyView || (isList && key === 'length')
    ? getReadonlyHandle(childNode)
    : getHandle(childNode);
}

/** What a name means on a pod that holds a `Map`, a `Set`, or an instance of a subclass of either. */
function resolveCollectionMember(
  handler: PodHandler,
  node: PodNode<unknown>,
  key: string | symbol,
  kind: number,
): unknown {
  if (typeof key === 'symbol') {
    if (key === Symbol.iterator && kind !== SUBCLASS) {
      return memberFunction(node, 'iterate');
    }
    return key === POD_NODE ? node : undefined;
  }
  const member = COLLECTION_MEMBERS[key];
  if (member === undefined || (member === ADD && kind === MAP)) {
    return resolvePodMethod(handler, node, key);
  }
  if (kind === SUBCLASS && member === SIZE) {
    throw new TypeError(SUBCLASS_IS_ONE_VALUE);
  }
  if (member >= WRITE && handler.isReadonlyView) {
    // Mutation methods simply do not exist on a read-only view
    return undefined;
  }
  if (member === SIZE) {
    return getSizeNode(node).get();
  }
  if (member === SET_OR_ENTRY && handler.isReadonlyView) {
    return undefined;
  }
  return memberFunction(node, key);
}

/**
 * Any other name on a pod of a collection: the methods every pod has (`peek`,
 * `onChange`, `reset`, `readonly`, ...) and `isHydrated` are what they are on any pod.
 * Nothing else is: a `Map`'s entries are reached with `get(key)` only, so its keys
 * `'size'` and `'get'` are entries like any other, and a typo is no pod.
 */
function resolvePodMethod(handler: PodHandler, node: PodNode<unknown>, key: string): unknown {
  const methodKind = METHOD_KINDS[key];
  if (methodKind !== undefined && methodKind !== LIST_METHOD) {
    return resolveProperty.call(handler, node, key);
  }
  return key === 'isHydrated' ? node.isHydrated : undefined;
}
