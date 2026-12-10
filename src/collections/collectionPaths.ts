import { collectionKind, KeyPresence, MAP, SET, SIZE_KEY } from './collectionValues';
import { entryStep, pathStep } from '../mcp/wire';

/**
 * How DevTools names the pod of an entry, once `enableMapsAndSets()` was called
 * (`collectionHooks.entryPathStep`, which the bridge in `devtools/resolveEvent.ts` asks
 * in place of `pathStep`): `Users.get("u1").name`, `Scores.get(42)`, as code writes the
 * read, with the key in JSON's spelling (`entryStep` in `mcp/wire.ts`, which the server
 * writes the path of a change with). The nodes of a collection's `size` and of its
 * `has(key)` are the engine's own, and are named as they are read: `Users.size`,
 * `Users.has("u1")`. `get_state` reads every such path back (`splitPath` in
 * `mcp/paths.ts`).
 */

/**
 * `pathStep`, followed by `pathAfter`, with the steps from a `Map` or a `Set`
 * (`parentValue`) to the pods kept among its children: `.get("u1")`, `.size`,
 * `.has("u1")`. Where no text names the key, the path stops at the collection: what came
 * after is dropped, the collection is reported whole, and nothing false is said. (A
 * `Set`'s members have no pod each: a pod under one that is no `size` or `has` is the
 * pod of a field from before the `Set`, and stops the path too.)
 */
export function entryPathStep(key: unknown, parentValue: unknown, pathAfter: string): string {
  const kind = collectionKind(parentValue);
  if (kind !== MAP && kind !== SET) {
    return pathStep(key, parentValue, pathAfter);
  }
  if (key === SIZE_KEY) {
    return `.size${pathAfter}`;
  }
  let step: string | undefined;
  if (key instanceof KeyPresence) {
    step = entryStep('has', key.presentKey);
  } else if (kind === MAP) {
    step = entryStep('get', key);
  }
  return step === undefined ? '' : step + pathAfter;
}
