/**
 * What is reported of a Valtio state: its snapshot (or what `select` made of it), copied
 * into plain data as it is reported.
 *
 * The copy is made inside the report's own protection, member by member: a getter that
 * throws as it is read (one in what `select` returned, or in a plain object inside a
 * `ref()`: Valtio's own snapshot reads the state's getters, and throws with them) is
 * written as `{ getterThrew: error }` in its place, and the rest of the state is
 * reported. Read later, as the session writes the value down, it made the whole value
 * unreadable.
 */

/**
 * `true` for what is copied member by member: an array, or an object of no kind of its
 * own (a plain object, or a class instance Valtio made a proxy of). Anything else (a
 * `Date`, a promise, a DOM node in a `ref()`, the snapshot of a `proxyMap()` or a
 * `proxySet()`, which calls itself a `Map` or a `Set`) is kept as it is, and written as
 * the session writes it.
 */
function isCopiedByMember(value: object): boolean {
  return Array.isArray(value) || Object.prototype.toString.call(value) === '[object Object]';
}

function copyValue(
  value: unknown,
  copyOther: (value: object) => unknown,
  ancestors: Map<object, object>,
): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  // An object met again inside itself is its copy met again: the session writes it as
  // `Circular` there, as it wrote the object itself before
  const copyOfAncestor = ancestors.get(value);
  if (copyOfAncestor !== undefined) {
    return copyOfAncestor;
  }
  if (!isCopiedByMember(value)) {
    return copyOther(value);
  }
  const holder = value as Record<string, unknown>;
  const copy: Record<string, unknown> | unknown[] = Array.isArray(value) ? [] : {};
  ancestors.set(value, copy);
  for (const key of Object.keys(holder)) {
    let member: unknown;
    try {
      member = copyValue(holder[key], copyOther, ancestors);
    } catch (error) {
      member = { getterThrew: error };
    }
    (copy as Record<string, unknown>)[key] = member;
  }
  ancestors.delete(value);
  return copy;
}

/**
 * `value` as plain data: arrays and objects copied member by member (their own
 * enumerable string keys, as JSON reads them), and anything else handed to `copyOther`,
 * which returns what is reported in its place.
 */
export function copyState(value: unknown, copyOther: (value: object) => unknown): unknown {
  return copyValue(value, copyOther, new Map());
}
