/**
 * The freeze check (`pnpm test:freeze`, `vitest.freeze.config.mjs`): the engine changes
 * a value in place only while it is a copy of its own that nobody has been handed. So
 * every value it hands out is frozen, deep, and every value that enters a pod from
 * outside is frozen too: a write that changed one of them in place would throw a
 * `TypeError` (modules are strict). The config's plugin calls these from the engine's
 * own source; nothing here imports it.
 *
 * Plain objects and lists are frozen. A `Map` or a `Set` the language made cannot be:
 * `Object.freeze` does not stop `Map.prototype.set`. So its four mutators are shadowed
 * on the value itself by functions that throw (`lockCollection`): the engine changes a
 * `Map` in place only while it is a copy of its own that nobody has been handed
 * (`enableMapsAndSets()`), and one it changed after that throws here. A `Date` or a
 * class instance is an atomic value, which the engine never writes into.
 */

const frozenValues = new WeakSet<object>();

const COLLECTION_MUTATORS = ['set', 'add', 'delete', 'clear'] as const;

/** A `Map` or a `Set` the language made, of this realm: what the engine writes in place. */
function isLanguageCollection(value: object): value is Map<unknown, unknown> | Set<unknown> {
  try {
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Map.prototype || prototype === Set.prototype;
  } catch {
    // (A `Proxy` that was revoked answers nothing: the tests store one on purpose)
    return false;
  }
}

/** Makes every mutator of `collection` throw, from now on. */
function lockCollection(collection: Map<unknown, unknown> | Set<unknown>): void {
  for (const mutator of COLLECTION_MUTATORS) {
    if (mutator in collection) {
      Object.defineProperty(collection, mutator, {
        configurable: true,
        value: () => {
          throw new TypeError(
            `Rocket State freeze check: ${mutator}() was called on a Map or a Set that was handed out`,
          );
        },
      });
    }
  }
}

function isPlainData(value: object): boolean {
  try {
    if (Array.isArray(value)) {
      return true;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === null || Object.getPrototypeOf(prototype) === null;
  } catch {
    // (A `Proxy` that was revoked answers nothing: the tests store one on purpose)
    return false;
  }
}

/** Called with every value the engine hands out (`handOut`), and the values roots start from. */
export function freezeDeep(value: unknown): void {
  if (typeof value !== 'object' || value === null || frozenValues.has(value)) {
    return;
  }
  frozenValues.add(value);
  if (isLanguageCollection(value)) {
    lockCollection(value);
    (value as Map<unknown, unknown>).forEach((item, key) => {
      freezeDeep(key);
      freezeDeep(item);
    });
    return;
  }
  if (!isPlainData(value)) {
    return;
  }
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor !== undefined && 'value' in descriptor) {
      freezeDeep(descriptor.value);
    }
  }
  Object.freeze(value);
}

/** The list a `push` is storing: a copy of the engine's own, which the next push may extend. */
let ownCopyBeingStored: unknown;

/** Called with every value a node is given (`applyValue`): it came from outside, or from the parent. */
export function freezeEntering(value: unknown): void {
  if (value === ownCopyBeingStored || typeof value !== 'object' || value === null) {
    return;
  }
  if (isLanguageCollection(value)) {
    // (Shallow, as below: what it holds is frozen where it enters a pod of its own)
    lockCollection(value);
    return;
  }
  if (!isPlainData(value)) {
    return;
  }
  // (Shallow: what it holds may be copies of the engine's own, which a later write of
  // theirs still changes in place. Each enters its own node frozen if it is replaced.)
  Object.freeze(value);
}

/** Runs the write of a `push`, whose list is the engine's own and is not frozen as it enters. */
export function storeOwnCopy(list: unknown, write: () => void): void {
  const outerCopy = ownCopyBeingStored;
  ownCopyBeingStored = list;
  try {
    write();
  } finally {
    ownCopyBeingStored = outerCopy;
  }
}
