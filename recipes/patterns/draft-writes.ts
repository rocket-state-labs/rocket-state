/**
 * Write to a draft with plain assignments, and helpers for the list methods a pod
 * does not have.
 *
 * The gap it fills: every write to a pod is a method call (`todo$.done.set(true)`),
 * and a list pod has `push` and `remove` only. Valtio and MobX let you assign and
 * call any array method; Immer (and Zustand's `immer` middleware) gives you a draft.
 *
 * `update(pod$, (draft) => { ... })` hands you a copy to change as you like, then
 * writes only what you changed, as one launch. A reader of a field you did not touch
 * is not woken, exactly as if you had called `.set()` on each changed field yourself.
 *
 * What it costs: the draft is a copy of everything the pod holds, and finding what
 * changed walks all of it. So hand it the smallest pod that covers your change:
 * `update(board$.todos[1], ...)`, not `update(board$, ...)`, for one todo of ten
 * thousand. A direct `.set()` on a field stays the cheapest write there is.
 */
import { launchPods, type Origin, type Pod } from 'rocket-state';

type AnyPod = Pod<unknown> & Record<string | number, Pod<unknown>>;

function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** A copy of the plain objects and arrays of `value`; `Date`, `Map` and the like are kept as they are. */
function createDraft<Value>(value: Value): Value {
  if (Array.isArray(value)) {
    return value.map(createDraft) as Value;
  }
  if (!isPlain(value)) {
    return value;
  }
  const draft: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    draft[key] = createDraft(value[key]);
  }
  return draft as Value;
}

// #region snippet
/** Writes the differences between what `pod$` holds and `next`, each at the deepest pod it can. */
function writeChanges(pod$: AnyPod, current: unknown, next: unknown): void {
  if (Object.is(current, next)) {
    return;
  }
  const haveSameKeys = (first: object, second: object): boolean =>
    Object.keys(first).length === Object.keys(second).length &&
    Object.keys(first).every((key) => key in second);
  const canDescend =
    (Array.isArray(current) && Array.isArray(next) && current.length === next.length) ||
    (isPlain(current) && isPlain(next) && haveSameKeys(current, next));
  if (!canDescend) {
    // Another shape (a longer list, a key added or removed), or a value of another kind
    pod$.set(next);
    return;
  }
  for (const key of Object.keys(next as object)) {
    writeChanges(
      pod$[key] as AnyPod,
      (current as Record<string, unknown>)[key],
      (next as Record<string, unknown>)[key],
    );
  }
}

/**
 * Change a draft of the pod's value with ordinary assignments and array methods.
 * What you changed is written as one launch; everything else keeps its reference.
 */
export function update<Value>(
  pod$: Pod<Value>,
  change: (draft: Value) => void,
  writeOrigin?: Origin,
): void {
  const current = pod$.peek();
  const draft = createDraft(current);
  change(draft);
  launchPods(() => writeChanges(pod$ as unknown as AnyPod, current, draft), writeOrigin);
}
// #endregion snippet

/** The array methods a list pod does not have, each as one write. */
export const list = {
  insert<Item>(list$: Pod<Item[]>, index: number, ...items: Item[]): void {
    list$.set((current) => [...current.slice(0, index), ...items, ...current.slice(index)]);
  },
  removeAt<Item>(list$: Pod<Item[]>, index: number, count = 1): void {
    list$.set((current) => [...current.slice(0, index), ...current.slice(index + count)]);
  },
  move<Item>(list$: Pod<Item[]>, from: number, to: number): void {
    list$.set((current) => {
      const next = current.slice();
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  },
  sort<Item>(list$: Pod<Item[]>, compare: (first: Item, second: Item) => number): void {
    list$.set((current) => current.slice().sort(compare));
  },
};
