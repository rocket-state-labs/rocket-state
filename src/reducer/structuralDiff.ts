import { copyFields } from '../values';
import { handOnToMiddleware } from './middlewareState';
import {
  isPlainData,
  noteStateObjects,
  readCollectionClass,
  type CollectionClass,
  type Fields,
  type ForEach,
  type StateObjects,
} from './stateObjects';

/**
 * `true` when both values can be compared field by field: both plain objects or both
 * arrays, of the same prototype, with the same fields. Anything else is taken as the
 * reducer returned it. (`Reflect.ownKeys` also names the fields a symbol names, and
 * leaves out the empty slots of a list, so `[undefined]` is not the same shape as a
 * list of one empty slot.)
 */
function haveSameShape(previousValue: unknown, nextValue: unknown): previousValue is Fields {
  if (
    !isPlainData(previousValue) ||
    !isPlainData(nextValue) ||
    Object.getPrototypeOf(previousValue) !== Object.getPrototypeOf(nextValue)
  ) {
    return false;
  }
  const nextKeys = Reflect.ownKeys(nextValue);
  return (
    nextKeys.length === Reflect.ownKeys(previousValue).length &&
    nextKeys.every((key) => ({}).hasOwnProperty.call(previousValue, key))
  );
}

/** The `set` of `Map` and the `add` of `Set` (which takes the key, and leaves the item). */
type Put = (this: unknown, key: unknown, item: unknown) => unknown;

const NO_FIELDS: Fields = {};

/**
 * Returns the value to store after a dispatch: what the reducer returned, with every
 * part that did not change replaced by the object the state already holds for it.
 *
 * A reducer usually returns freshly allocated objects. Stored as they are, every pod
 * below them would hold a new reference and wake its readers. So:
 *
 *  - an object the state already holds is stored as it is: nothing in it can have
 *    changed, whether the reducer left it where it was or put it somewhere else;
 *  - a plain object or list the reducer made that is equal, field for field, to the
 *    one the state holds in that place is that previous object: its pod is not touched
 *    and its readers are not woken;
 *  - any other object the reducer made is stored as a copy, in which each part is
 *    worked out the same way. The reducer's own objects are never stored, so nothing
 *    it (or a middleware) does to them later reaches the state.
 *
 * One object of the result is one object of the state, and two are two: whatever is
 * stored for an object the first time it is met (`storedParts`) is stored in every
 * other place the reducer put it, and an object of the state is taken by one object of
 * the result only (`takenObjects`). An object of the state the result holds anywhere,
 * also inside another object of the state it holds, takes itself; so does the first
 * equal copy of it. Any other equal copy is stored as a copy. So a record shared in
 * the result is shared in the state, and two records the reducer keeps apart (a draft
 * and the record a list still holds, two keys of one `Map`) stay apart.
 *
 * Plain objects and lists are matched by place first, all of them; a `Map` or a `Set`
 * has no places, and is filled after that walk, with what it decided. What is stored
 * then does not depend on the order of the fields.
 *
 * An instance of a subclass of `Map` or `Set` is a class instance: it cannot be copied
 * (its private fields cannot be read), so it is stored as it is. So is a `Map` or a
 * `Set` with fields of its own (a `label`, a `Symbol.toStringTag`): a copy would have to
 * carry them, one of which may stand where the prototype has a getter. Everything such
 * a collection holds is stored as it is too, wherever else the reducer put it: a record
 * that is a key of it must still find its entry. The walk is then made again, with
 * those objects known from the start: a dispatch that makes no such collection walks
 * once. (Nothing kept as it is has a getter called: `noteStateObjects`.)
 *
 * A plain object or list the reducer made is data: storing it reads its fields (the
 * copy reads them, and so does the comparison), a getter included, and the state holds
 * what was read. A later dispatch that keeps the copy reads nothing.
 */
export function reuseUnchangedParts(
  previousState: unknown,
  nextState: unknown,
  stateObjects: StateObjects,
  /** Given what a middleware is to be handed (`handOnToMiddleware`), when the pod has one. */
  handOn?: (middlewareState: unknown) => void,
): unknown {
  // (The state it was created with is walked at the first dispatch, and after a reset;
  // any other state is known already)
  noteStateObjects(previousState, stateObjects);
  /** For each object the reducer made, in this walk: what is stored for it. */
  const storedParts = new Map<unknown, unknown>();
  /** The objects of the state that an object of the result is stored as (noted when first needed). */
  let takenObjects: WeakSet<object> | undefined;
  /** How to fill each `Map` and `Set` copy, once every place is decided. */
  const collectionsToFill: Array<() => void> = [];
  /** `true` when this walk found a collection to store as it is (see the end). */
  let hasKeptCollection = false;

  /**
   * A `Map` or a `Set` the language made, which the reducer made: an empty one of the
   * same kind, filled at the end. (It has no fields of its own, so its `forEach` is the
   * built-in one, of whichever realm it comes from.)
   */
  function copyCollection(
    collection: Map<unknown, unknown>,
    collectionClass: CollectionClass,
  ): object {
    const copy = new (
      collectionClass as unknown as new () => Map<unknown, unknown> & Set<unknown>
    )();
    // (A Set's `add` takes the key, which is the item, and leaves the second argument)
    const put = (collectionClass === Map ? copy.set : copy.add) as Put;
    // Noted before it is filled: a record in it that points back at it meets the copy
    storedParts.set(collection, copy);
    stateObjects.add(copy);
    collectionsToFill.push(() => {
      (collectionClass.prototype.forEach as ForEach).call(collection, (item, key) => {
        put.call(copy, store(undefined, key), store(undefined, item));
      });
    });
    return copy;
  }

  function store(previousValue: unknown, nextValue: unknown): unknown {
    // (Asked first: nearly every part is the object it was, and that needs no look-up)
    if (
      Object.is(previousValue, nextValue) ||
      typeof nextValue !== 'object' ||
      nextValue === null ||
      stateObjects.has(nextValue)
    ) {
      return nextValue;
    }
    if (storedParts.has(nextValue)) {
      // Met before: the same object in a second place, or an object inside itself
      return storedParts.get(nextValue);
    }
    if (!isPlainData(nextValue)) {
      const collectionClass = readCollectionClass(nextValue);
      if (collectionClass === undefined) {
        // A `Date`, a class instance: stored as the reducer returned it
        return nextValue;
      }
      // Built in (its prototype's prototype is what a plain object's is, as in
      // `cloneDeep`), and nothing of its own beyond its entries: copied
      if (
        isPlainData(Object.getPrototypeOf(nextValue)) &&
        Reflect.ownKeys(nextValue).length === 0
      ) {
        return copyCollection(nextValue as Map<unknown, unknown>, collectionClass);
      }
      // An instance of a subclass, or one with fields of its own: it, and everything it
      // holds, are objects of the state from now on. This walk may have stored one of
      // them as something else already, so the next walk knows them from the start.
      noteStateObjects(nextValue, stateObjects);
      hasKeptCollection = true;
      return nextValue;
    }
    const nextFields = nextValue as Fields;
    const copy: Fields = Array.isArray(nextFields)
      ? (nextFields.slice() as unknown as Fields)
      : copyFields(nextFields as Record<string, unknown>);
    // Noted before it is filled, so that what it contains can point back at it
    storedParts.set(nextValue, copy);
    // Parts are compared with what the state holds under the same key, also when the two
    // differ in shape: the rows a longer list still has are then the rows it had
    const previousFields = isPlainData(previousValue) ? (previousValue as Fields) : NO_FIELDS;
    let hasChanged = !haveSameShape(previousValue, nextValue);
    for (const key of Reflect.ownKeys(nextFields)) {
      const previousPart = previousFields[key];
      const storedPart = store(previousPart, nextFields[key]);
      copy[key] = storedPart;
      if (!Object.is(storedPart, previousPart)) {
        hasChanged = true;
      }
    }
    if (!hasChanged) {
      if (takenObjects === undefined) {
        // Every object of the state the result holds is taken by itself, also one that
        // sits inside another object of the state the reducer returned as it is (a
        // record a list still holds, next to an equal draft of it). Walked once per
        // dispatch, and only by a dispatch in which an equal copy is met.
        takenObjects = new WeakSet();
        noteStateObjects(nextState, takenObjects);
      }
      // Another object of the result may be stored as it already: this one is then a copy
      if (!takenObjects.has(previousValue as object)) {
        takenObjects.add(previousValue as object);
        storedParts.set(nextValue, previousValue);
        return previousValue;
      }
    }
    stateObjects.add(copy);
    return copy;
  }

  const storedState = store(previousState, nextState);
  // (Filling one can find more: the loop reads the list as it grows)
  for (const fill of collectionsToFill) {
    fill();
  }
  // This walk may have stored something such a collection holds as something else:
  // the next one knows all of them from the start, and finds no new one
  if (hasKeptCollection) {
    return reuseUnchangedParts(previousState, nextState, stateObjects, handOn);
  }
  handOn?.(handOnToMiddleware(nextState, storedState, storedParts, takenObjects));
  return storedState;
}
