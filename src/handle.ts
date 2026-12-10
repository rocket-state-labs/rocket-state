import type { PodNode } from './node';

/**
 * Every pod handed to user code (a Proxy, or the node itself for leaf values)
 * answers this symbol with its underlying `PodNode`. Internal modules use it to
 * get from the public handle back to the node without a lookup table.
 */
export const POD_NODE: unique symbol = /* @__PURE__ */ Symbol('rocket-state.node');

/** The `isHydrated` pod of each root created with `persist`, by its node (`PodNode.isHydrated`). */
export const hydrationFlags = /* @__PURE__ */ new WeakMap<object, object>();

/** Returns the `PodNode` behind any pod handle (callers pass real pods). */
export function getPodNode(pod$: object): PodNode<unknown> {
  return (pod$ as { [POD_NODE]: PodNode<unknown> })[POD_NODE];
}

/** Like `getPodNode`, for values that may be a pod look-alike with its own `.get()`. */
export function findPodNode(source: object): PodNode<unknown> | undefined {
  return (source as { [POD_NODE]?: PodNode<unknown> })[POD_NODE];
}
