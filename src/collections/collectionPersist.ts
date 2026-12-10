import { collectionKind, MAP } from './collectionValues';
import type { PodNode } from '../node';
import { NO_KEY } from '../registry';
import { copyFields, copyWithChild, hasOwnKey, isTraversable, readChildValue } from '../values';

/**
 * Persistence's walk to the place of a pod once `enableMapsAndSets()` was called
 * (`collectionHooks.withEntriesFrom`, asked first by `withValueFrom` in `persist.ts`).
 * It is that walk and `withValueAt` (`registry.ts`) in one, with one difference: it
 * steps into the entries of a `Map` by key, as into the fields of an object. So a pod
 * of an entry that was reset while the stored value loaded keeps what it holds for its
 * key inside the stored `Map` (as a list's row is the row at its position), and one
 * that `restorePods({ except })` left out takes what was stored for its key. Everywhere
 * else it does what the walk of `persist.ts` does: change the two together.
 */

/** Given where the walk stops: the value it was to be laid into is left as it is. */
const STOP: unknown = {};

function isMap(value: unknown): value is Map<unknown, unknown> {
  return collectionKind(value) === MAP;
}

/** Whether `place` has `key`: an entry of a `Map`, or an own field of a plain object or a list. */
function hasKey(place: unknown, key: unknown): boolean {
  return isMap(place) ? place.has(key) : hasOwnKey(place, key as string | number);
}

/**
 * `target` with the place of `node` given what `node` has in `source` (see
 * `withValueFrom` in `persist.ts` for what `isKept` means): the two are values of the
 * root `node` belongs to.
 */
export function withEntriesFrom(
  target: unknown,
  source: unknown,
  node: PodNode<unknown>,
  isKept: boolean,
): unknown {
  const path: unknown[] = [];
  let ancestor = node;
  while (ancestor.parent !== undefined) {
    path.unshift(ancestor.keyInParent);
    ancestor = ancestor.parent;
  }
  const laid = layPlace(target, source, path, 0, isKept);
  return laid === STOP ? target : laid;
}

/**
 * `targetPlace` (what `target` holds at `path[depth]`'s parent) with the rest of the
 * path laid from `sourcePlace`, `targetPlace` itself where nothing changes, or `STOP`.
 */
function layPlace(
  targetPlace: unknown,
  sourcePlace: unknown,
  path: unknown[],
  depth: number,
  isKept: boolean,
): unknown {
  const key = path[depth] as string | number;
  const isInSource = hasKey(sourcePlace, key);
  const neededPlace = isKept ? sourcePlace : targetPlace;
  if (
    // A list gains no row this way, and loses none: a row is only touched where both have it
    ((Array.isArray(targetPlace) || Array.isArray(sourcePlace)) &&
      !(isInSource && hasKey(targetPlace, key))) ||
    !(isTraversable(neededPlace) || isMap(neededPlace))
  ) {
    return STOP;
  }
  const isLastKey = depth >= path.length - 1;
  const targetChild = readChildValue(targetPlace, key);
  let child: unknown;
  if (isLastKey) {
    // What the node has in `source`, or `NO_KEY` where `source` has no such key
    child = isInSource ? readChildValue(sourcePlace, key) : NO_KEY;
  } else {
    child = layPlace(targetChild, readChildValue(sourcePlace, key), path, depth + 1, isKept);
    if (child === STOP) {
      return STOP;
    }
  }
  return withChild(targetPlace, sourcePlace, key, child, isLastKey);
}

/**
 * `place` with `child` under `key` (`NO_KEY`: with `key` taken away), as `withValueAt`
 * writes it: nothing is copied where nothing changes, and a key that was not there is
 * written also when it holds `undefined`. A place that is no container is made: a `Map`
 * where `source` had one there, an object anywhere else.
 */
function withChild(
  place: unknown,
  sourcePlace: unknown,
  key: string | number,
  child: unknown,
  isLastKey: boolean,
): unknown {
  const placeHasKey = hasKey(place, key);
  if (child === NO_KEY) {
    if (!placeHasKey) {
      // Nothing here to take the key away from
      return place;
    }
    if (isMap(place)) {
      const entries = new Map(place);
      entries.delete(key);
      return entries;
    }
    const fieldsWithoutKey = copyFields(place as Record<string, unknown>);
    delete fieldsWithoutKey[key];
    return fieldsWithoutKey;
  }
  // (Below the last key, the same child means that nothing was changed there)
  if ((placeHasKey || !isLastKey) && Object.is(child, readChildValue(place, key))) {
    return place;
  }
  if (isMap(place) || (isMap(sourcePlace) && !isTraversable(place))) {
    return new Map(isMap(place) ? place : undefined).set(key, child);
  }
  return copyWithChild(isTraversable(place) ? place : undefined, key, child);
}
