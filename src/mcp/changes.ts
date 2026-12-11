import { matchItems, type ItemMatch } from './listChanges';
import { entryStep, labelInPath, pathStep } from './wire';

/**
 * Works out what a write changed: the paths whose value is another one now.
 * The values are what the app sent as JSON, so they are strings, numbers, booleans,
 * `null`, arrays, plain objects and tags (`isTag`), and nothing else. Two `Map`s are
 * compared entry by entry (`Users.get("u1").name`) where text names every key, and two
 * lists item by item where their items can be told apart (`listChanges.ts`).
 */

/** One path that holds another value than before. A side that is absent did not exist. */
export interface ValueChange {
  /**
   * `Cart.items[2].qty`: the pod's label, then the steps leading to the value, as the
   * DevTools bridge writes them (`pathStep`): `Rollout["eu.west"]` for a name with a dot.
   */
  path: string;
  before?: unknown;
  after?: unknown;
  /**
   * In a list whose items moved: the item at `path` (its position now) was not in the
   * list before. Without the mark, a side that is absent says the position did not exist.
   */
  inserted?: true;
  /** In a list whose items moved: the item that was at `path` (its position before) is gone. */
  removed?: true;
  /**
   * The items of the list at `path` are in another order: `before` and `after` are what
   * tells them apart (their `id`, their `key`, or the items themselves), in each order.
   */
  reordered?: true;
}

export interface ChangeList {
  changes: ValueChange[];
  /** How many more paths changed than `changes` holds (a write that replaces a long list changes many). */
  moreChanges: number;
}

/** A write that changes more paths than this is summed up after them. */
const MOST_CHANGES_KEPT = 20;

function isContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  return typeof value === 'object' && value !== null;
}

/**
 * `{ __type: 'Map', value: [...] }`: what the app sent for a value JSON cannot hold.
 * The app writes an object of its own that has a `__type` under the tag `Object`, so
 * every object with one is a tag, and a tag is one value: its parts are no paths of
 * the app's state.
 */
export function isTag(value: unknown): value is { __type: unknown; value?: unknown } {
  return isContainer(value) && !Array.isArray(value) && '__type' in value;
}

/**
 * The entries of a `Map` as the app sends it (`{ __type: 'Map', value: [[key, value], ...] }`),
 * by the step that names each (`.get("u1")`), or `undefined` when that is not a `Map`, or
 * when the text of one of its keys names none (an object, `null`): such a `Map` is one
 * value, and is reported whole.
 */
function entriesByStep(value: unknown): Map<string, unknown> | undefined {
  if (!isTag(value) || value.__type !== 'Map' || !Array.isArray(value.value)) {
    return undefined;
  }
  const entries = new Map<string, unknown>();
  for (const pair of value.value as unknown[]) {
    const step = Array.isArray(pair) ? entryStep('get', pair[0]) : undefined;
    if (step === undefined) {
      return undefined;
    }
    entries.set(step, (pair as unknown[])[1]);
  }
  return entries;
}

/** The keys of both containers: every position of the longer list, every name of either object. */
function keysOfBoth(before: object, after: object): string[] {
  return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
}

function keepChange(change: ValueChange, list: ChangeList): void {
  if (list.changes.length === MOST_CHANGES_KEPT) {
    list.moreChanges += 1;
    return;
  }
  list.changes.push(change);
}

/**
 * Two lists whose items moved, item by item: what was removed (at its position before),
 * what was inserted and what changed (at its position now), and one change for the order.
 */
function collectItemChanges(
  path: string,
  before: unknown[],
  after: unknown[],
  match: ItemMatch,
  list: ChangeList,
): void {
  const stepTo = (position: number): string => path + pathStep(position, after, '');
  for (const position of match.removedPositions) {
    keepChange({ path: stepTo(position), before: before[position], removed: true }, list);
  }
  const insertedPositions = new Set(match.insertedPositions);
  const positionsBefore = new Map(
    match.keptItems.map(([positionBefore, positionAfter]) => [positionAfter, positionBefore]),
  );
  after.forEach((item, position) => {
    if (insertedPositions.has(position)) {
      keepChange({ path: stepTo(position), after: item, inserted: true }, list);
      return;
    }
    collectChanges(stepTo(position), before[positionsBefore.get(position) as number], item, list);
  });
  if (match.isReordered) {
    const { identitiesBefore, identitiesAfter } = match;
    keepChange({ path, before: identitiesBefore, after: identitiesAfter, reordered: true }, list);
  }
}

function collectChanges(path: string, before: unknown, after: unknown, list: ChangeList): void {
  if (before === after) {
    return;
  }
  const match = Array.isArray(before) && Array.isArray(after) && matchItems(before, after);
  if (match) {
    collectItemChanges(path, before as unknown[], after as unknown[], match, list);
    return;
  }
  const entriesBefore = entriesByStep(before);
  const entriesAfter = entriesBefore && entriesByStep(after);
  if (entriesBefore !== undefined && entriesAfter !== undefined) {
    for (const step of new Set([...entriesBefore.keys(), ...entriesAfter.keys()])) {
      collectChanges(path + step, entriesBefore.get(step), entriesAfter.get(step), list);
    }
    return;
  }
  const canCompareInside =
    isContainer(before) &&
    isContainer(after) &&
    Array.isArray(before) === Array.isArray(after) &&
    !isTag(before) &&
    !isTag(after);
  if (canCompareInside) {
    const beforeRecord = before as Record<string, unknown>;
    const afterRecord = after as Record<string, unknown>;
    for (const key of keysOfBoth(beforeRecord, afterRecord)) {
      const keyPath = path + pathStep(key, after, '');
      collectChanges(keyPath, beforeRecord[key], afterRecord[key], list);
    }
    return;
  }
  if (isTag(before) && JSON.stringify(before) === JSON.stringify(after)) {
    // Two tags that say the same (a `Date` written again) are no change
    return;
  }
  const change: ValueChange = { path };
  if (before !== undefined) {
    change.before = before;
  }
  if (after !== undefined) {
    change.after = after;
  }
  keepChange(change, list);
}

/**
 * The paths below the pod labelled `label` whose value differs between `before` and `after`.
 * Two containers of the same kind are compared key by key; anything else that
 * differs, a tag included, is one change at its own path.
 */
export function findChanges(label: string, before: unknown, after: unknown): ChangeList {
  const list: ChangeList = { changes: [], moreChanges: 0 };
  collectChanges(labelInPath(label), before, after, list);
  return list;
}
