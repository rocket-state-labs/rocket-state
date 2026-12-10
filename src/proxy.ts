import { getPodNode, POD_NODE } from './handle';
import type { PodNode } from './node';
import { activeSubscriber, earlierState } from './tracking';

/**
 * Thin Proxy wiring. A trap only decides what a property name means — a pod
 * method, or a child pod — and delegates everything else to `PodNode`.
 * No state logic lives in this file.
 */

/**
 * What a method name means. Every other property name is a child pod. (Exported with
 * the table below for the trap of ref pods, `refPod.ts`, which only an app that calls
 * `refPod()` carries.)
 */
export const READ_METHOD = 1;
const WRITE_METHOD = 2;
/**
 * `push` and `remove`: write methods of a list (and of an empty slot that may become
 * one). On a plain object these names are ordinary keys.
 */
export const LIST_METHOD = 3;

/**
 * The kind of every pod method, by name. Every property read of every pod asks here
 * first, and one look-up costs less than comparing the name with each method name in
 * turn. `__proto__: null` gives the object no prototype, so a child called
 * `constructor` or `toString` finds nothing here.
 */
export const METHOD_KINDS = {
  __proto__: null,
  get: READ_METHOD,
  peek: READ_METHOD,
  onChange: READ_METHOD,
  snapshot: READ_METHOD,
  set: WRITE_METHOD,
  restore: WRITE_METHOD,
  reset: WRITE_METHOD,
  hydrate: WRITE_METHOD,
  readonly: WRITE_METHOD,
  push: LIST_METHOD,
  remove: LIST_METHOD,
} as unknown as Record<string, number | undefined>;

type NodeMethods = Record<string, (...methodArguments: unknown[]) => unknown>;

/**
 * The node whose method was asked for last. A method is nearly always called right
 * where it is asked for (`row$.get()`), and then takes its node from here instead of
 * asking the Proxy a second time, which would be a second trip through the trap.
 * (A method that is asked for and not called, and `push`, leave the node here until
 * the next method is asked for: at most one node is ever held on to this way.)
 */
let methodNode: PodNode<unknown> | undefined;

/**
 * One shared function per method name serves every Proxy: `state$.get` allocates
 * nothing. When called, the function finds the node of its `this` (the Proxy) and
 * forwards the call, which is why pod methods must be called on the pod: a method
 * called detached from it (`const { get } = state$`) has no `this`, and throws.
 */
const sharedMethods: Record<string, unknown> = {};

/**
 * What the trap of a ref pod (`refPod.ts`) hands out for a method name: the function
 * every pod shares, with `node` noted for its call, as `resolveProperty` does in line.
 */
export function sharedMethodFor(node: PodNode<unknown>, methodName: string): unknown {
  methodNode = node;
  return (sharedMethods[methodName] ??= createSharedMethod(methodName));
}

function createSharedMethod(methodName: string): unknown {
  if (methodName === 'push') {
    // Any number of items. (A list is seldom pushed to in a tight loop: the pod is asked.)
    return function (this: object, ...items: unknown[]): unknown {
      return getPodNode(this).push(...items);
    };
  }
  // Every other method takes at most two arguments (a value and an origin, a listener
  // and its options), and handing on exactly two allocates nothing per call
  return function (
    this: object | undefined,
    firstArgument: unknown,
    secondArgument: unknown,
  ): unknown {
    const node = methodNode;
    // Let go of right away: a pod nobody holds any more is not to be kept alive from here
    methodNode = undefined;
    // (Called on another pod than it was asked of, or kept and called later: the pod is asked)
    const isNodeOfPod =
      this !== undefined && (node?.handle === this || node?.readonlyHandle === this);
    const nodeOfPod = (isNodeOfPod ? node : getPodNode(this as object)) as unknown as NodeMethods;
    return nodeOfPod[methodName](firstArgument, secondArgument);
  };
}

export interface PodHandler extends ProxyHandler<PodNode<unknown>> {
  /** `true` for the handler of read-only views, which have no mutation methods. */
  readonly isReadonlyView: boolean;
}

/**
 * The `get` trap of both handlers. The engine calls a trap with its handler as
 * `this`, which is how one function serves writable pods and read-only views
 * without a wrapper function per trap. (Ref pods have a copy of it of their own,
 * `resolveRefProperty` in `refPod.ts`, and so has the trap `enableMapsAndSets()` puts in
 * its place, `resolveCollectionProperty` in `collections/collectionTrap.ts`: change the three together.)
 */
export function resolveProperty(
  this: PodHandler,
  node: PodNode<unknown>,
  key: string | symbol,
): unknown {
  if (typeof key === 'symbol') {
    return key === POD_NODE ? node : undefined;
  }

  const methodKind = METHOD_KINDS[key];
  // `push` and `remove` are methods of the value the read is about. For a read that
  // answers as of an earlier moment (`earlierState`) that is the value of then: a
  // field `remove` of the object a pod held then is still that field when the pod
  // holds a list now. (Only these two names ever ask, and only while one is read.)
  let listValue: unknown;
  if (
    methodKind !== undefined &&
    (methodKind !== LIST_METHOD ||
      Array.isArray((listValue = earlierState ? node.peek() : node.currentValue)) ||
      listValue == null)
  ) {
    if (methodKind !== READ_METHOD && this.isReadonlyView) {
      // Mutation methods simply do not exist on a read-only view
      return undefined;
    }
    methodNode = node;
    return (sharedMethods[key] ??= createSharedMethod(key));
  }
  if (key === 'isHydrated' && node.isHydrated !== undefined) {
    return node.isHydrated;
  }

  const isList = Array.isArray(node.currentValue);
  // (Whether anything is recording is asked last: most child pods are not those of a list)
  if (isList && key !== 'length' && activeSubscriber !== undefined) {
    // `list$[2]` means "whatever is at index 2". Item nodes follow their items
    // when the list resizes, so a reader that addressed an item by position must
    // also re-run on a resize; depending on the length achieves exactly that.
    node.getChild('length').get();
  }
  const childNode = node.getChild(key);
  // The length of a list is not to be written: it follows the list. (Only a reset
  // that is given it puts it back, by writing the list: `restorePods({ only })`)
  return this.isReadonlyView || (isList && key === 'length')
    ? getReadonlyHandle(childNode)
    : getHandle(childNode);
}

export function rejectAssignment(): never {
  throw new Error('Rocket State: use .set() to change a pod');
}

/**
 * Any write to a pod that has no write methods: an assignment to a read-only view, a
 * reducer pod or a computed pod, and a computed pod handed to `restorePods()`.
 */
export function rejectReadonlyWrite(): never {
  throw new Error('Rocket State: this pod is read-only');
}

// (`enableMapsAndSets()` gives both a `get` trap of its own, which answers for a pod that
// holds a `Map` or a `Set` and answers every other pod as `resolveProperty` does: an app
// that never calls it runs this trap, untouched. `collections/index.ts`)
export const writableHandler: PodHandler = {
  get: resolveProperty,
  set: rejectAssignment,
  isReadonlyView: false,
};

export const readonlyHandler: PodHandler = {
  get: resolveProperty,
  set: rejectReadonlyWrite,
  isReadonlyView: true,
};

/**
 * Returns the cached writable handle for a node.
 *
 * A node holding an object of any kind — or an empty slot that may later hold
 * one — gets a Proxy, so its keys can be reached as child pods. A node holding a
 * string, number, or boolean needs no child access, so the node itself is the
 * handle: `count$.get()` is then a direct method call with no Proxy trap in
 * between. A primitive's handle is upgraded to a Proxy if the node later receives
 * an object, and also when it is asked for by a read that answers as of an earlier
 * moment (`earlierState`) in which it held one: `entry$.queue` must then reach the
 * field of the object `entry$` held, also when it holds a string now.
 */
export function getHandle(node: PodNode<unknown>): object {
  const value = node.currentValue;
  // `typeof null` is 'object' too, which is exactly what is wanted here. (The value
  // of then is asked last, and only of a string, number or boolean: anything else
  // has a Proxy anyway. A pod that held nothing then has no child to reach then.)
  const canHaveChildren =
    typeof value === 'object' ||
    value === undefined ||
    (earlierState !== undefined && typeof node.peek() === 'object');
  if (node.handle === undefined || (canHaveChildren && node.handle === node)) {
    node.handle = canHaveChildren ? new Proxy(node, writableHandler) : node;
  }
  return node.handle;
}

interface ComputedHandle {
  [POD_NODE]: PodNode<unknown>;
}

/**
 * The prototype of every computed pod's handle: made with the first computed pod. (A
 * function declared at the top of a module is created as the page loads, at about 180
 * bytes of heap each, whether or not it is ever used; one inside a function that has
 * not run costs about 15. Many pages have no computed pod.)
 */
let computedPodMethods: object | undefined;

function createComputedPodMethods(): object {
  /**
   * What a computed pod's handle falls back on for a property that is not one of its
   * four methods: the child pod of that name. The Proxy sits *behind* the methods, as
   * the prototype of the object that holds them, so `total$.get()` finds its method
   * first and never comes through a trap; only `summary$.total` does.
   */
  const computedChildHandler: ProxyHandler<object> = {
    get(_target, key, computedHandle: ComputedHandle): unknown {
      // (A read method never comes here.) A computed pod has no write method, as a
      // read-only view has none: their names are reserved, and give nothing. `push` and
      // `remove` are no such names: only a list that can be written has them as methods,
      // and in an object they are fields like any other.
      if (typeof key === 'symbol' || (METHOD_KINDS[key] as number) < LIST_METHOD) {
        return undefined;
      }
      return computedHandle[POD_NODE].getChild(key).handle;
    },
    set: rejectReadonlyWrite,
  };

  /** The methods every computed pod's handle has, each a direct call on its node. */
  return {
    __proto__: new Proxy({}, computedChildHandler),
    get(this: ComputedHandle): unknown {
      return this[POD_NODE].get();
    },
    peek(this: ComputedHandle): unknown {
      return this[POD_NODE].peek();
    },
    onChange(this: ComputedHandle, listener: never, options: never): unknown {
      return this[POD_NODE].onChange(listener, options);
    },
    snapshot(this: ComputedHandle): unknown {
      return this[POD_NODE].snapshot();
    },
  };
}

/**
 * Creates the handle of a computed pod (or of one of its fields): an object that
 * holds nothing but its node, has the four read methods, and answers any other
 * name with the child pod of that name. Not the node itself, whose own fields
 * (`version`, `namedChildren`, ...) would hide a field of the same name in the value.
 */
export function createComputedHandle(node: PodNode<unknown>): object {
  return { __proto__: (computedPodMethods ??= createComputedPodMethods()), [POD_NODE]: node };
}

/** Returns the cached read-only view of a node (always a Proxy, so `.set` is truly absent). */
export function getReadonlyHandle(node: PodNode<unknown>): object {
  if (node.readonlyHandle === undefined) {
    node.readonlyHandle = new Proxy(node, readonlyHandler);
  }
  return node.readonlyHandle;
}
