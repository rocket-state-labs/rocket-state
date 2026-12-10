import { getPodNode } from './handle';
import type { PodNode } from './node';
import { takeOrigin, type Origin } from './origin';
import { handOut, launchPods, readActiveOrigin } from './tracking';
import type { RestorePodsOptions } from './types';
import {
  copyFields,
  copyWithChild,
  hasFields,
  hasOwnKey,
  isTraversable,
  readChildValue,
} from './values';

export interface WeakReference<Target extends object> {
  deref(): Target | undefined;
}

/**
 * Registry of root pods that currently differ from their initial value.
 *
 * A pod registers itself on its first write rather than on creation: a pod that
 * was never written has nothing to restore, so creating pods costs nothing here.
 * Entries are weak references, so a registered pod can still be garbage collected.
 */
const modifiedPodReferences = new Set<WeakReference<PodNode<unknown>>>();

let collectedPodCleanup: FinalizationRegistry<WeakReference<PodNode<unknown>>> | undefined;

/** Drops the registry entry of a pod once the pod itself has been garbage collected. */
function forgetCollectedPod(collectedReference: WeakReference<PodNode<unknown>>): void {
  modifiedPodReferences.delete(collectedReference);
}

/** For an engine without `WeakRef`: a reference that holds its pod. */
function createStrongReference(node: PodNode<unknown>): WeakReference<PodNode<unknown>> {
  return { deref: () => node };
}

/**
 * Called by a root node the first time it is written after creation or after a restore.
 *
 * No function is made in here. One made in here would hold on to this call's `node`
 * for as long as it lives, and the one the `FinalizationRegistry` is given lives for
 * good: the first pod a program wrote was never collected, with everything it held.
 */
export function trackModifiedPod(node: PodNode<unknown>): void {
  const reference: WeakReference<PodNode<unknown>> =
    typeof WeakRef === 'function' ? new WeakRef(node) : createStrongReference(node);
  node.modifiedReference = reference;
  modifiedPodReferences.add(reference);

  if (typeof FinalizationRegistry === 'function') {
    collectedPodCleanup ??= new FinalizationRegistry(forgetCollectedPod);
    // (The reference is also what takes this entry back, when the pod is restored)
    collectedPodCleanup.register(node, reference, reference);
  }
}

/** Takes `node` out of the registry: it holds what it was created with. */
function forgetModifiedPod(node: PodNode<unknown>): void {
  const reference = node.modifiedReference;
  if (reference !== undefined) {
    modifiedPodReferences.delete(reference);
    // A pod that is written and restored a million times must not leave a million entries
    collectedPodCleanup?.unregister(reference);
    node.modifiedReference = undefined;
  }
}

function restoreNode(node: PodNode<unknown>): void {
  node.reset();
  forgetModifiedPod(node);
}

/** Given as the value to put at a path: the key at its end is taken away instead. */
export const NO_KEY: unknown = {};

/**
 * For a persisted root once it has loaded, by its node: called when a reset reaches
 * the root or a pod below it, also one that leaves the value as it was (storage may
 * hold something else: an account the pod could not read, which a sign-out must
 * remove). A map, not a field of every node: only a persisted root has one.
 */
export const storesAfterReset = /* @__PURE__ */ new WeakMap<object, () => void>();

/**
 * `baseValue` with what is at `path` (from `depth` on) replaced by `value`, or with
 * the key at the end of `path` taken away for `NO_KEY`. Only the objects on the way
 * there are copied; one that cannot hold the next key (a string, a `Date`) gives way
 * to an object that can.
 */
export function withValueAt(
  baseValue: unknown,
  path: Array<string | number>,
  depth: number,
  value: unknown,
): unknown {
  const key = path[depth] as string | number;
  const container = isTraversable(baseValue) ? baseValue : undefined;
  const hasKey = hasOwnKey(container, key);
  const isLastKey = depth === path.length - 1;
  if (value === NO_KEY && !hasKey) {
    // Nothing here to take the key away from
    return baseValue;
  }
  if (value === NO_KEY && isLastKey) {
    const fieldsWithoutKey = copyFields(container as Record<string, unknown>);
    delete fieldsWithoutKey[key];
    return fieldsWithoutKey;
  }
  const baseChild = readChildValue(container, key);
  const child = isLastKey ? value : withValueAt(baseChild, path, depth + 1, value);
  // (What is put there may be what was there from the start: then nothing is copied. A
  // key that was not there is written also when it holds `undefined`: it is a key now.)
  return hasKey && Object.is(child, baseChild) ? baseValue : copyWithChild(container, key, child);
}

/** `true` when `node` is one of `nodes`, or is below one of them. */
function isWithin(node: PodNode<unknown> | undefined, nodes: Array<PodNode<unknown>>): boolean {
  return node !== undefined && (nodes.includes(node) || isWithin(node.parent, nodes));
}

/**
 * The pods a reset leaves out, given the mark of the reset before it. A pod is out of
 * a reset for good only if every reset so far left it out: what an earlier reset
 * covered stays reset, whatever a later one keeps "as it is". So after a whole reset
 * nothing is left out, and after one that left pods out, only what both leave out.
 */
function findPodsStillKept(
  markBefore: unknown,
  keptNodes: Array<PodNode<unknown>>,
): Array<PodNode<unknown>> {
  if (markBefore === undefined) {
    return keptNodes;
  }
  const keptBefore = Array.isArray(markBefore) ? (markBefore[1] as Array<PodNode<unknown>>) : [];
  return [
    ...keptNodes.filter((keptNode) => isWithin(keptNode, keptBefore)),
    ...keptBefore.filter((keptNode) => isWithin(keptNode.parent, keptNodes)),
  ];
}

/**
 * What a root is given by a reset that leaves pods below it out: its value, and those pods.
 */
type KeptParts = [value: unknown, keptNodes: Array<PodNode<unknown>>];

/** What `node` was created with: a child's is found through its root, which holds it. */
export function readInitialValue(node: PodNode<unknown>): unknown {
  if (node.parent === undefined) {
    return node.initialValue;
  }
  return readChildValue(readInitialValue(node.parent), node.keyInParent);
}

/**
 * Works out, for every root that holds a child pod to leave out of the reset, the
 * value the root is given instead of its initial one: the initial value with each
 * such child as it is now. The root is then written once, so a pod that is kept is
 * never emptied and filled again, and a reader of it is not woken.
 *
 * A pod is kept in its own place only where that place is in plain objects all the
 * way down, now and in the initial value. Anywhere else the place that is kept is the
 * highest one that is not: a list, whose rows have no place of their own in its
 * initial value (they are told apart by position, and the positions of the two lists
 * need not be the same rows), or what holds no object now or held none at the start
 * (`null`, a `Date`). A place built there instead turned a list into an object with
 * a list's prototype, or gave a record half its fields. A pod of a key its parent
 * does not have keeps having none: a field the app took away is not given back its
 * first value.
 *
 * The mark names the pod that was left out, or the list it is in, whatever place was
 * kept for it: a stored value that is still loading is taken for that pod only.
 */
function findPartsToKeep(excludedNodes: Set<PodNode<unknown>>): Map<PodNode<unknown>, KeptParts> {
  const partsToKeep = new Map<PodNode<unknown>, KeptParts>();
  for (const excludedNode of Array.from(excludedNodes)) {
    let leftOutNode = excludedNode;
    let keptNode = excludedNode;
    let rootNode = excludedNode;
    const path: Array<string | number> = [];
    while (rootNode.parent !== undefined) {
      const parent = rootNode.parent;
      if (Array.isArray(parent.currentValue)) {
        leftOutNode = parent;
      }
      if (hasFields(parent.currentValue) && hasFields(readInitialValue(parent))) {
        path.unshift(rootNode.keyInParent);
      } else {
        keptNode = parent;
        path.length = 0;
      }
      rootNode = parent;
    }
    if (keptNode === rootNode) {
      // A root that was listed itself, or one that holds no object to keep a part of
      excludedNodes.add(rootNode);
    } else if (!excludedNodes.has(rootNode)) {
      const parts = partsToKeep.get(rootNode) ?? [rootNode.initialValue, []];
      // (`handOut`: the value stays in the pod too, where a later write, of this launch
      // or of a later one, must not change it in place)
      const keptValue = hasOwnKey(keptNode.parent?.currentValue, keptNode.keyInParent)
        ? handOut(keptNode.currentValue)
        : NO_KEY;
      parts[0] = withValueAt(parts[0], path, 0, keptValue);
      parts[1].push(leftOutNode);
      partsToKeep.set(rootNode, parts);
    }
  }
  return partsToKeep;
}

/**
 * Restores pods to the value they were created with, as one launch.
 *  - `restorePods()` resets every modified pod (component-scoped pods are exempt).
 *  - `restorePods({ except: [settings$] })` resets everything but the listed pods
 *    (a listed child pod such as `state$.user` keeps its value while its siblings reset).
 *  - `restorePods({ only: [cart$] })` resets just the listed pods.
 * An `origin(...)` as the last argument says where the reset came from.
 */
export function restorePods(options?: RestorePodsOptions, writeOrigin?: Origin): void;
export function restorePods(writeOrigin: Origin): void;
export function restorePods(...restoreArguments: unknown[]): void {
  const writeOrigin = takeOrigin(restoreArguments);
  const options = restoreArguments[0] as RestorePodsOptions | undefined;
  const listedNodes = (options?.only ?? options?.except ?? []).map(getPodNode);
  if (listedNodes.includes(undefined as never)) {
    // Said before anything is reset: half a logout is worse than none. (A pod made by
    // another copy of the library, one `import`ed and one `require`d, is not one here.)
    throw new TypeError('Rocket State: restorePods() takes pods');
  }
  launchPods(() => {
    if (options?.only !== undefined) {
      listedNodes.forEach(restoreNode);
      return;
    }

    const excludedNodes = new Set(listedNodes);
    const partsToKeep = findPartsToKeep(excludedNodes);
    for (const reference of Array.from(modifiedPodReferences)) {
      const node = reference.deref();
      const parts = node && partsToKeep.get(node);
      if (node === undefined) {
        modifiedPodReferences.delete(reference);
      } else if (excludedNodes.has(node)) {
        // Left as it is
      } else if (parts === undefined) {
        restoreNode(node);
      } else {
        // Reset around what it is to keep. The mark says which pods those are: a
        // stored value that is still loading is taken for them, and for nothing else.
        // (The root stays in the registry also when it holds what it was created
        // with: a bare `restorePods()` that follows must still reach it.)
        node.resetBy = [readActiveOrigin() || true, findPodsStillKept(node.resetBy, parts[1])];
        node.hydrate(parts[0]);
        storesAfterReset.get(node)?.();
      }
    }
  }, writeOrigin);
}
