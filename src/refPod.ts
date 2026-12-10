import { getPodNode, POD_NODE } from './handle';
import { labelFromHook } from './instrumentation';
import { PodNode, type PodNodeOptions } from './node';
import type { PodPersistence } from './pod';
import {
  LIST_METHOD,
  METHOD_KINDS,
  READ_METHOD,
  rejectAssignment,
  rejectReadonlyWrite,
  sharedMethodFor,
} from './proxy';
import { earlierState } from './tracking';
import { collectionHooks } from './values';
import type {
  Comparator,
  PersistedPodOptions,
  PersistedRefPod,
  PodOptions,
  RefPod,
  StrictPersistedRefPod,
  WhenFieldNamed,
} from './types';

/**
 * Ref pods: pods with no `.get()`. A ref pod is a node like any other (`PodNode`), and
 * only its handles differ: a Proxy whose trap below answers `get` with nothing, and
 * whose child pods are ref pods too. Nothing of this file runs for a plain pod, and an
 * app that never calls `refPod()` carries none of it (as `persist()` carries its own
 * code): no plain pod's trap asks whether it is a ref.
 *
 * The handles of a ref pod's node are kept where a plain node keeps its own (`handle`,
 * `readonlyHandle`): the shared methods know their node from there in one trip, and
 * engine code that asks a node for its handle (`getHandle`) is given the ref pod's. A
 * node of a ref pod is reached through a ref pod's handle only, unless a ref pod is
 * forced past the types into `<Satellite.Each>`, whose rows then make plain pods of
 * the item nodes they reach first.
 */

interface RefHandler extends ProxyHandler<PodNode<unknown>> {
  /** `true` for the handler of the read-only views of ref pods. */
  readonly isReadonlyView: boolean;
}

/**
 * The `get` trap of a ref pod: `resolveProperty` of `proxy.ts`, with three differences
 * (change the two together). `get` is nobody's method and nobody's child; `readonly`
 * gives the read-only view of a ref pod; and a position read in a list records nothing:
 * a plain pod's `list$[2]` makes whoever is recording depend on the list's `length`,
 * and a ref pod is never a dependency. Its children are ref pods.
 */
function resolveRefProperty(
  this: RefHandler,
  node: PodNode<unknown>,
  key: string | symbol,
): unknown {
  if (typeof key === 'symbol') {
    return key === POD_NODE ? node : undefined;
  }
  // The read that subscribes is not there at all: not a function that throws, and not
  // a child pod called `get` either (the name stays reserved, as on every pod)
  if (key === 'get') {
    return undefined;
  }
  const methodKind = METHOD_KINDS[key];
  let listValue: unknown;
  if (
    methodKind !== undefined &&
    (methodKind !== LIST_METHOD ||
      Array.isArray((listValue = earlierState ? node.peek() : node.currentValue)) ||
      listValue == null)
  ) {
    if (methodKind !== READ_METHOD && this.isReadonlyView) {
      return undefined;
    }
    return key === 'readonly' ? readonlyRefView : sharedMethodFor(node, key);
  }
  if (key === 'isHydrated' && node.isHydrated !== undefined) {
    return node.isHydrated;
  }
  const childNode = node.getChild(key);
  // (The length of a list follows the list, and is not to be written)
  return this.isReadonlyView || (key === 'length' && Array.isArray(node.currentValue))
    ? getRefReadonlyHandle(childNode)
    : getRefHandle(childNode);
}

const refHandler: RefHandler = {
  get: resolveRefProperty,
  set: rejectAssignment,
  isReadonlyView: false,
};

/** The handler of a ref pod's read-only view, which has the trap of `refHandler` through its prototype. */
const readonlyRefHandler: RefHandler = {
  __proto__: refHandler,
  set: rejectReadonlyWrite,
  isReadonlyView: true,
} as RefHandler;

// Known to `enableMapsAndSets()`, which gives the trap above a `Map` and a `Set` of its own
// (`collections/collectionRefTrap.ts`), whichever of the two runs first. A registration
// and not a test in the trap: an app with ref pods and no switch pays this line, and no
// comparison per read. (Neither file imports the other. A line that runs as the file
// loads keeps the trap in any bundle that imports anything of this file: only `refPod()`
// and `useRefPod()` may, so that an app without ref pods leaves the whole file out)
collectionHooks.refPodHandler = refHandler;

/**
 * The handle of a ref pod's node: always a Proxy, also for a string, number or boolean
 * (whose plain handle is the node itself, and the node has `get`).
 */
function getRefHandle(node: PodNode<unknown>): object {
  if (node.handle === undefined) {
    node.handle = new Proxy(node, refHandler);
  }
  return node.handle;
}

function getRefReadonlyHandle(node: PodNode<unknown>): object {
  if (node.readonlyHandle === undefined) {
    node.readonlyHandle = new Proxy(node, readonlyRefHandler);
  }
  return node.readonlyHandle;
}

/** `ref$.readonly()`: the view of a ref pod, which has no `get` either. */
function readonlyRefView(this: object): object {
  return getRefReadonlyHandle(getPodNode(this));
}

/**
 * Creates the root of a ref pod with the options as the node takes them (a label made
 * by the caller: `refPod/...`, or `useRefPod/...` for the hook). A function is a value
 * here, never a compute function: a ref holds callbacks, and a computed pod that nobody
 * can read with `.get()` would follow nothing.
 */
export function createRefPod<T>(initialValue: T, options: PodNodeOptions<T> | undefined): object {
  const node = new PodNode<T>(initialValue, undefined, '', options);
  const ref$ = getRefHandle(node as PodNode<unknown>);
  const persistence = (options as PodOptions<T> | undefined)?.persist as
    PodPersistence | null | undefined;
  // As `pod()` does (`null` is no persistence: options built from optional values pass it)
  if (persistence != null) {
    if (typeof persistence.persistRoot !== 'function') {
      throw new TypeError("Rocket State: persist takes persist('key')");
    }
    persistence.persistRoot(node as PodNode<unknown>);
  }
  return ref$;
}

/** The options of a pod, with a comparator given alone made into an option. */
export function readPodOptions<T>(
  shouldUpdateOrOptions: Comparator<T> | PodOptions<T> | undefined,
): PodOptions<T> | undefined {
  return typeof shouldUpdateOrOptions === 'function'
    ? { shouldUpdate: shouldUpdateOrOptions }
    : shouldUpdateOrOptions;
}

// The first overload comes before the ordinary persisted one: a value with a field called
// `isHydrated` takes it (see `pod()`)
/**
 * Creates a ref pod: a pod that can be written like any other and is read with
 * `.peek()` alone. It has no `.get()`, so reading it never subscribes anything: use it
 * for what a component, a satellite or a computed pod needs to know without being
 * woken by it (the latest callback, a timer, a DOM measurement, a draft). Its child
 * pods are ref pods; `.onChange()` still tells a listener of every change.
 *
 *  - `refPod(initialValue)`, `refPod(initialValue, shouldUpdate)`.
 *  - `refPod(initialValue, { identify, shouldUpdate, restorable, persist: persist('key') })`.
 *  - `refPod(() => {})` holds the function: a ref pod is never computed.
 */
export function refPod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedRefPod<T>;
export function refPod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedRefPod<T>;
export function refPod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): RefPod<T>;
export function refPod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): unknown {
  const options = readPodOptions(shouldUpdateOrOptions);
  return createRefPod(
    initialValue,
    options && {
      ...options,
      // DevTools names it `refPod/<identify>`
      identify: labelFromHook('refPod', options.identify),
    },
  );
}
