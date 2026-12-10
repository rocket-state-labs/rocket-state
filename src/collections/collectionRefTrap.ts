import { memberFunction, SUBCLASS_IS_ONE_VALUE, valueReadAbout } from './collectionMembers';
import { ADD, COLLECTION_MEMBERS, ENTRY_READ, READ, SIZE } from './collectionTrap';
import { collectionKind, MAP, NOT_A_COLLECTION, SUBCLASS } from './collectionValues';
import type { PodNode } from '../node';
import { LIST_METHOD, METHOD_KINDS } from '../proxy';
import { collectionHooks } from '../values';

/**
 * A ref pod (`refPod()`, `useRefPod()`) that holds a `Map` or a `Set`, once
 * `enableMapsAndSets()` was called. `refPod.ts` puts the handler of every ref pod's
 * `Proxy` in `collectionHooks.refPodHandler` as it loads, and the switch gives it a trap
 * that asks `resolveRefCollectionMember` first and hands every other pod to the trap of
 * before (`resolveRefProperty`): so neither file imports the other (an app with the
 * switch and no ref pod ships none of `refPod.ts`, and one with ref pods and no switch
 * none of this), and a ref pod of an app without the switch makes no call more.
 *
 * A ref pod has no `get` of either form, so a `Map` in one has no pod per entry. Its
 * reads (`size`, `has`, the iterators) never make it a dependency, as `peek()` does
 * not; its writes are the writes of a `Map` or a `Set`, and a read-only view has none.
 */

/** The untracked read a ref pod gives for each of the reads of a collection (`collectionMembers.ts`). */
const REF_READS: Record<string, string> = {
  __proto__: null,
  has: 'refHas',
  keys: 'refKeys',
  values: 'refValues',
  entries: 'refEntries',
  forEach: 'refForEach',
} as unknown as Record<string, string>;

type RefTrap = (this: RefHandler, node: PodNode<unknown>, key: string | symbol) => unknown;

interface RefHandler {
  get?: unknown;
  readonly isReadonlyView: boolean;
}

/**
 * Called by the switch: the handler `refPod.ts` registered takes the trap below now,
 * and one it registers later (a ref pod's code loaded after the switch was called)
 * takes it as it registers, through a setter put where it registers.
 */
export function enableRefCollections(): void {
  const registered = collectionHooks.refPodHandler;
  Object.defineProperties(collectionHooks, {
    refPodHandler: { set: answerCollectionsFirst, configurable: true },
  });
  if (registered !== undefined) {
    answerCollectionsFirst(registered);
  }
}

function answerCollectionsFirst(handler: RefHandler): void {
  const refTrap = handler.get as RefTrap;
  handler.get = function (this: RefHandler, node: PodNode<unknown>, key: string | symbol) {
    const member = resolveRefCollectionMember(node, key, this.isReadonlyView);
    return member === undefined ? refTrap.call(this, node, key) : (member ?? undefined);
  } satisfies RefTrap;
}

/**
 * What `key` means on the ref pod of `node`: `undefined` for "as on any ref pod" (the
 * pod holds no collection, or the name is a method every pod has), `null` for nothing
 * at all, and otherwise the member.
 */
export function resolveRefCollectionMember(
  node: PodNode<unknown>,
  key: string | symbol,
  isReadonlyView: boolean,
): unknown {
  const value = valueReadAbout(node);
  const kind = collectionKind(value);
  if (kind === NOT_A_COLLECTION) {
    // (A `Map | null` ref pod writes an entry into the `Map` it is to hold, as a plain pod does)
    return value == null && key === 'set' && !isReadonlyView
      ? memberFunction(node, key)
      : undefined;
  }
  if (typeof key === 'symbol') {
    return key === Symbol.iterator && kind !== SUBCLASS
      ? memberFunction(node, 'refIterate')
      : undefined;
  }
  const member = COLLECTION_MEMBERS[key];
  if (member === undefined || member === ENTRY_READ || (member === ADD && kind === MAP)) {
    // `peek`, `onChange`, `readonly`, ... and `isHydrated` are what they are on any ref
    // pod (and `get` is nothing there); any other name is nothing: a `Map`'s entries
    // are no child pods, and a ref pod has no pod per entry
    const methodKind = METHOD_KINDS[key];
    return (methodKind !== undefined && methodKind !== LIST_METHOD) || key === 'isHydrated'
      ? undefined
      : null;
  }
  if (member === SIZE) {
    if (kind === SUBCLASS) {
      throw new TypeError(SUBCLASS_IS_ONE_VALUE);
    }
    return (value as Map<unknown, unknown>).size;
  }
  if (member === READ) {
    return memberFunction(node, REF_READS[key] as string);
  }
  // `set`, `add`, `delete`, `clear`: a read-only view has none
  return isReadonlyView ? null : memberFunction(node, key);
}
