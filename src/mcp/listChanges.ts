/**
 * How two versions of a list are lined up before they are compared. By position is
 * right while every item stays where it was; one item inserted at the front of a
 * hundred moves all the others, and compared by position it would read as a hundred
 * changes that hide the one that happened. So a list whose items can be told apart
 * (primitives by their value, objects by an `id` or a `key` field) is lined up by
 * that, as soon as one of the items both versions hold has moved.
 */

/** How the items of two lists correspond, when they are not compared by position. */
export interface ItemMatch {
  /** `[position before, position after]` of every item both lists hold, in the order of the list after. */
  keptItems: Array<[number, number]>;
  /** Positions, in the list before, of the items the list after does not hold. */
  removedPositions: number[];
  /** Positions, in the list after, of the items the list before did not hold. */
  insertedPositions: number[];
  /** Whether the items both lists hold are in another order. */
  isReordered: boolean;
  /** What tells each item apart, in the order of each list: shown when the order changed. */
  identitiesBefore: unknown[];
  identitiesAfter: unknown[];
}

/** The fields that name an item of a list of objects, the first one that every item has. */
const IDENTIFYING_FIELDS = ['id', 'key'];

function isPrimitive(value: unknown): boolean {
  return value === null || (typeof value !== 'object' && typeof value !== 'function');
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  // (An object with a `__type` is a tag, one value: see `isTag` in `changes.ts`)
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value) && !('__type' in value)
  );
}

/** The value of `field` of every item, or `undefined` when one has none, or two share one. */
function identitiesByField(list: unknown[], field: string): unknown[] | undefined {
  const identities = list.map((item) => {
    const identity = isPlainRecord(item) ? item[field] : undefined;
    return typeof identity === 'string' || typeof identity === 'number' ? identity : undefined;
  });
  const isEveryOneNamed = identities.every((identity) => identity !== undefined);
  return isEveryOneNamed && new Set(identities).size === identities.length ? identities : undefined;
}

/** What tells the items of both lists apart, or `undefined` when nothing does. */
function findIdentities(before: unknown[], after: unknown[]): [unknown[], unknown[]] | undefined {
  if (before.every(isPrimitive) && after.every(isPrimitive)) {
    // (A value may be in a list twice: its first copy before goes with its first copy after)
    return [before, after];
  }
  for (const field of IDENTIFYING_FIELDS) {
    const identitiesBefore = identitiesByField(before, field);
    const identitiesAfter = identitiesBefore && identitiesByField(after, field);
    if (identitiesBefore !== undefined && identitiesAfter !== undefined) {
      return [identitiesBefore, identitiesAfter];
    }
  }
  return undefined;
}

/**
 * How the items of `before` and `after` correspond, or `undefined` when the two are
 * best compared by position: nothing tells their items apart, or no item both hold
 * has moved (it changed in place, or items were added or removed at the end only).
 */
export function matchItems(before: unknown[], after: unknown[]): ItemMatch | undefined {
  const identities = findIdentities(before, after);
  if (identities === undefined) {
    return undefined;
  }
  const [identitiesBefore, identitiesAfter] = identities;
  const positionsBefore = new Map<unknown, number[]>();
  identitiesBefore.forEach((identity, position) => {
    positionsBefore.set(identity, [...(positionsBefore.get(identity) ?? []), position]);
  });
  const keptItems: Array<[number, number]> = [];
  const insertedPositions: number[] = [];
  identitiesAfter.forEach((identity, positionAfter) => {
    const positionBefore = positionsBefore.get(identity)?.shift();
    if (positionBefore === undefined) {
      insertedPositions.push(positionAfter);
    } else {
      keptItems.push([positionBefore, positionAfter]);
    }
  });
  if (keptItems.every(([positionBefore, positionAfter]) => positionBefore === positionAfter)) {
    return undefined;
  }
  const keptPositionsBefore = new Set(keptItems.map(([positionBefore]) => positionBefore));
  const removedPositions = identitiesBefore
    .map((_identity, position) => position)
    .filter((position) => !keptPositionsBefore.has(position));
  // Kept items in the order of the list after: their positions before rise unless they moved
  const isReordered = keptItems.some(
    ([positionBefore], index) => index > 0 && positionBefore < keptItems[index - 1][0],
  );
  return {
    keptItems,
    removedPositions,
    insertedPositions,
    isReordered,
    identitiesBefore,
    identitiesAfter,
  };
}
