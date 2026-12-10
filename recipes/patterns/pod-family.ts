/**
 * A pod per id, made on demand.
 *
 * The gap it fills: Jotai's `atomFamily` and Recoil's `atomFamily` / `selectorFamily`
 * give you one piece of state per parameter. Rocket State has no helper for it,
 * because it is a `Map` and one function.
 *
 * Reach for it when the ids are not known up front and each one needs state of its
 * own (the draft of each open document, the expanded state of each tree node). When
 * the things live in one list anyway, a list pod is simpler: `todos$[index]` is
 * already a pod per item.
 */
import { pod, type ComputedPod, type Pod } from 'rocket-state';

export interface PodFamily<Key, Member> {
  /** The member for `key`: created on first use, the same one ever after. */
  (key: Key): Member;
  /** Forgets a key, so its pod can be garbage collected. */
  remove(key: Key): void;
  /** The keys that have a member right now. */
  keys(): Key[];
}

// #region snippet
/** One member per key, built by `create` the first time the key is asked for. */
export function family<Key, Member>(create: (key: Key) => Member): PodFamily<Key, Member> {
  const members = new Map<Key, Member>();
  const get = (key: Key): Member => {
    if (!members.has(key)) {
      members.set(key, create(key));
    }
    return members.get(key) as Member;
  };
  return Object.assign(get, {
    remove: (key: Key) => void members.delete(key),
    keys: () => Array.from(members.keys()),
  });
}

/** `atomFamily`: a writable pod per key, labelled for DevTools when `identify` is given. */
export function podFamily<Key extends string | number, Value>(
  initialValue: (key: Key) => Value,
  identify?: string,
): PodFamily<Key, Pod<Value>> {
  return family((key) =>
    pod(
      initialValue(key),
      identify === undefined ? undefined : { identify: `${identify}(${key})` },
    ),
  );
}

/** `selectorFamily`: a computed pod per key. */
export function computedFamily<Key, Value>(
  compute: (key: Key) => Value,
): PodFamily<Key, ComputedPod<Value>> {
  return family((key) => pod(() => compute(key)));
}
// #endregion snippet
