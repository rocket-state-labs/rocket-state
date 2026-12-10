import { copyFields } from '../values';
import { isPlainData, readOwnData, type Fields } from './stateObjects';

/** What `handedParts` holds for an object while its fields are walked. */
const BEING_WALKED = {};

/**
 * The `nextState` a middleware is handed: what the reducer returned, with every part the
 * store kept as it was replaced by the store's own object. So `previousState.user ===
 * nextState.user` tells the truth, and a part the reducer made stays the reducer's: a
 * middleware that changes it changes neither the state nor what DevTools shows.
 *
 * `storedParts` is what the diff stored for each object the reducer made, and
 * `takenObjects` holds the objects of the state an equal copy was stored as (and the
 * objects the result holds, never a copy). For an object the reducer made:
 *
 *  - stored as the state's object in its place (equal in every part): that object;
 *  - a `Map` or a `Set` (stored as a copy): that copy, as in the state;
 *  - none of whose parts is replaced here: itself;
 *  - otherwise: a copy of it, with the replaced parts.
 *
 * What the store kept as it is (an object of the state, a class instance, a collection
 * kept as it is) is not in `storedParts`, and is handed on as it is, never walked. An
 * object the reducer put in two places is one object here too. Fields are read through
 * their descriptors: no getter is called.
 *
 * A result with an object that leads back to itself is handed on as the state that was
 * stored (`storedState`): what points back at the object would be handed it before it is
 * known whether it is itself or a copy.
 */
export function handOnToMiddleware(
  nextState: unknown,
  storedState: unknown,
  storedParts: Map<unknown, unknown>,
  takenObjects: WeakSet<object> | undefined,
): unknown {
  /** What each object the reducer made is handed on as. */
  const handedParts = new Map<unknown, unknown>();
  let hasLoop = false;

  function handOn(value: unknown): unknown {
    // (A text is never looked up: a long one would be hashed for nothing)
    if (typeof value !== 'object' || value === null || !storedParts.has(value)) {
      return value;
    }
    if (handedParts.has(value)) {
      const handedPart = handedParts.get(value);
      hasLoop ||= handedPart === BEING_WALKED;
      return handedPart;
    }
    const storedPart = storedParts.get(value);
    if (!isPlainData(value) || takenObjects?.has(storedPart as object)) {
      handedParts.set(value, storedPart);
      return storedPart;
    }
    handedParts.set(value, BEING_WALKED);
    const fields = value as Fields;
    let copy: Fields | undefined;
    for (const key of Reflect.ownKeys(fields)) {
      const part = readOwnData(fields, key);
      const handedPart = handOn(part);
      if (Object.is(handedPart, part)) {
        continue;
      }
      // The copy holds the other fields as the reducer gave them (as a spread does: a
      // field that is not enumerable is left out of it)
      copy ??= Array.isArray(fields)
        ? (fields.slice() as unknown as Fields)
        : copyFields(fields as Record<string, unknown>);
      copy[key] = handedPart;
    }
    const handedPart = copy ?? value;
    handedParts.set(value, handedPart);
    return handedPart;
  }

  const handedState = handOn(nextState);
  return hasLoop ? storedState : handedState;
}
