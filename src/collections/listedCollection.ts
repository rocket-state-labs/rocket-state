import { SUBCLASS_IS_ONE_VALUE } from './collectionMembers';
import { collectionKind, SUBCLASS } from './collectionValues';
import { ComputedPodNode } from '../computed';
import type { PodNode } from '../node';

/**
 * What `<Satellite.Each>` is given to list, as the collections' code sees it (asked by
 * `useEntryRows` and, with the switch of `rocket-state/collections` alone, by
 * `rejectListWithoutRows`), before the list's own rows are left to take the pod.
 *
 * Its kind (`collectionKind`) of what the pod holds now: a computed pod is worked out
 * (`peek()`, in the render, which wakes nobody: bringing a computed pod up to date tells
 * no reader; its error is the render's, met by the nearest error boundary, as a computed
 * list's is). An instance of a subclass of `Map` or `Set` is one value and has no rows:
 * it says so here, with the error the syntax of a `Map` throws on one, where the list's
 * rows would show nothing.
 */
export function kindToList(podNode: PodNode<unknown>): number {
  const kind = collectionKind(
    podNode instanceof ComputedPodNode ? podNode.peek() : podNode.currentValue,
  );
  if (kind === SUBCLASS) {
    throw new TypeError(SUBCLASS_IS_ONE_VALUE);
  }
  return kind;
}
