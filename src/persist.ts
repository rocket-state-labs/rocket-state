import { ComputedPodNode } from './computed';
import { hydrationFlags } from './handle';
import { hydrateByPosition, PodNode, type PodNodeOptions } from './node';
import type { PodPersistence } from './pod';
import { NO_KEY, storesAfterReset, trackModifiedPod, withValueAt } from './registry';
import { reportUncaughtError } from './reportError';
import { launchPods, queueSubscriber, type QueuedSubscriber } from './tracking';
import type { PersistOption, PersistSettings, StorageAdapter } from './types';
import {
  collectionHooks,
  hasFields,
  hasOwnKey,
  isTraversable,
  kindOf,
  readChildValue,
} from './values';

/** The hydration status pod of a persisted pod is bookkeeping, not app state. */
const HYDRATION_STATUS_OPTIONS: PodNodeOptions<boolean> = { restorable: false };

/**
 * Keeps a pod in storage: pass the result as the `persist` option of `pod()` or
 * `usePod()`. The pod loads what was stored under `key` when it is created, and
 * writes every change back. `localStorage` is used unless a `storage` is given.
 *
 * ```ts
 * const settings$ = pod({ theme: 'light' }, { persist: persist('settings') });
 * const cart$ = pod(emptyCart, { persist: persist({ key: 'cart', storage: AsyncStorage }) });
 * ```
 *
 * The result only describes where the value is kept: two pods given the same one are
 * two pods kept under the same key, as two pods given the same key are.
 */
export function persist(keyOrSettings: string | PersistSettings): PersistOption {
  // An object of the library's own, which `pod()` asks to attach a pod and nothing else:
  // only an app that calls `persist()` reaches the code of this file. (`persistRoot` has
  // the same short name in every build: `PINNED_PROPERTY_NAMES` in `tsup.config.ts`.)
  return {
    persistRoot(node: PodNode<unknown>): void {
      if (!(node instanceof PodNode)) {
        // The option carries this copy's code: the pod of another copy would load, and
        // have no `isHydrated` and no reset of this copy's reach it. Said before
        // anything is read from storage
        throw new TypeError(
          'Rocket State: persist() and pod() come from two copies of rocket-state',
        );
      }
      const hydrationStatus = new PodNode<boolean>(false, undefined, '', HYDRATION_STATUS_OPTIONS);
      // Handed out as a computed pod, which follows the loading and nothing else: it has
      // no write method, and `restorePods({ only: [state$.isHydrated] })` leaves it be
      hydrationFlags.set(
        node,
        new ComputedPodNode(() => hydrationStatus.get(), undefined, undefined, '').handle as object,
      );
      attachPersistence(node, keyOrSettings, () => hydrationStatus.set(true));
    },
  } satisfies PodPersistence as unknown as PersistOption;
}

// A persisted pod loads its stored value once, then writes every change back as JSON.
// `Map`, `Set`, `Date` and `BigInt` are written as tagged objects:
// `{ __type: 'Map', value: [...] }`. So is an object of the app's own that has a
// `__type` field, which would otherwise be taken for a tag when it is loaded.

type TaggedValue = { __type?: unknown; value?: unknown } | null;

/** `true` for a list of two: an entry of a `Map`, or a field of the oldest `Object` tag. */
function isPair(row: unknown): boolean {
  return Array.isArray(row) && row.length === 2;
}

/**
 * How each tagged value is made again from what was stored under its tag. Each asks
 * whether it is what this package writes under that tag (text for a date or a large
 * number, a list for the rest), and gives `undefined` (or throws) where it is not:
 * that is another program's record, which happens to have a `__type` and a `value`
 * (a `Map` row of three columns, a date that is no date).
 */
const REVIVERS: Record<string, ((storedValue: unknown) => unknown) | undefined> = {
  // (No prototype: a tag named `constructor` or `toString` finds nothing here)
  __proto__: null as never,
  Map: (entries) =>
    Array.isArray(entries) && entries.every(isPair)
      ? new Map(entries as Array<[unknown, unknown]>)
      : undefined,
  Set: (items) => (Array.isArray(items) ? new Set(items) : undefined),
  Date: (text) => {
    const date = new Date(text as string);
    // (An invalid date is written as `''`; `"next-billing-period"` was never written)
    return typeof text === 'string' && (text === '' || date.toJSON() === text) ? date : undefined;
  },
  BigInt: (digits) => {
    const number = BigInt(digits as string);
    return typeof digits === 'string' && String(number) === digits ? number : undefined;
  },
  Object: (typeAndFields) => {
    if (!Array.isArray(typeAndFields)) {
      return undefined;
    }
    const fields: unknown = typeAndFields[1];
    if (typeAndFields.length === 2 && hasFields(fields)) {
      return { __type: typeAndFields[0], ...fields };
    }
    // The build of 2026-11-27 wrote every field as a `[name, value]` pair, `__type`
    // among them: what it stored still loads
    return typeAndFields.length > 0 && typeAndFields.every(isPair)
      ? Object.fromEntries(typeAndFields as Array<[string, unknown]>)
      : undefined;
  },
};

/**
 * How each kind that JSON cannot hold is written under its tag: from the value itself
 * and from what JSON made of it. (No prototype: a kind named `constructor` finds nothing.)
 */
const ENCODERS: Record<string, ((original: never, json: unknown) => unknown) | undefined> = {
  __proto__: null as never,
  Map: (entries: Iterable<unknown>) => Array.from(entries),
  Set: (items: Iterable<unknown>) => Array.from(items),
  // (An invalid date has no text: `''` makes one again, where `null` would make 1970)
  Date: (_date, text) => text || '',
  // JSON has no such number, and `JSON.stringify` throws when it meets one
  BigInt: String,
};

// A `function`, not an arrow, because it reads the original value through `this[key]`:
// `JSON.stringify` has already replaced a `Date` with its `toJSON()` string in `value`.
function tagSpecialValue(this: Record<string, unknown>, key: string, value: unknown): unknown {
  const originalValue = this[key];
  const kind = kindOf(originalValue);
  const encode = ENCODERS[kind];
  if (encode !== undefined) {
    return { __type: kind, value: encode(originalValue as never, value) };
  }
  // Asked of `value`, which is what will be written: also what a `toJSON()` returned.
  // A `__type` that holds `undefined` is left out by JSON as any such field is, and
  // keeps its default when the value is loaded.
  if (hasFields(value) && value.__type !== undefined) {
    // The app's own data. Stored as it is, it would be taken for a tag when loaded.
    // Its other fields stay an object, so that JSON treats them as it treats any
    // object's (a field that holds `undefined` is left out, and keeps its default).
    const { __type: appType, ...otherFields } = value;
    return { __type: 'Object', value: [appType, otherFields] };
  }
  return value;
}

/** `JSON.parse` revives inner values first, so a tagged value's contents are already restored. */
function reviveSpecialValue(_key: string, value: unknown): unknown {
  const tag = (value as TaggedValue)?.__type;
  // A tag is exactly a `__type` that names one and a `value`. Data that merely has a
  // `__type` field (written by an earlier version of the app, or by other code, also
  // one that is a list or an object) is left as it is.
  const revive = typeof tag === 'string' ? REVIVERS[tag] : undefined;
  if (revive === undefined || Object.keys(value as object).length !== 2) {
    return value;
  }
  try {
    const revived = revive((value as { value?: unknown }).value);
    return revived === undefined ? value : revived;
  } catch {
    // Not what this package writes under that tag (text that is no number)
    return value;
  }
}

/** JSON with tagged Map / Set / Date support. */
export function serializeValue(value: unknown): string {
  return JSON.stringify(value, tagSpecialValue);
}

export function deserializeValue(serialized: string): unknown {
  return JSON.parse(serialized, reviveSpecialValue);
}

/**
 * Calls `onSettled(true, value)` with what `result` gives: its value at once, or, for a
 * promise (any object with a `then`), the value it settles with, later; and
 * `onSettled(false, NO_KEY)` when it rejects. Its `then` is read once and called at
 * once, as `await` does (and in the same turn: whoever waits for the same promise finds
 * the next write started): a storage operation may be watched once only. A `then` that
 * throws is a failure, and so is `NO_KEY` itself (nothing was asked of storage).
 */
function whenSettled(
  result: unknown,
  onSettled: (isFulfilled: boolean, value?: unknown) => void,
): void {
  try {
    const then = (result as PromiseLike<unknown> | null | undefined)?.then;
    if (typeof then === 'function') {
      then.call(
        result,
        (value) => onSettled(true, value),
        () => onSettled(false, NO_KEY),
      );
      return;
    }
  } catch {
    onSettled(false, NO_KEY);
    return;
  }
  onSettled(result !== NO_KEY, result);
}

/**
 * Collects every pod below `node` that was reset while the stored value was still
 * loading (`account$.reset()` at a log out that came first): a reset is not undone by
 * what was stored before it, so these keep what they hold when the stored value
 * comes in.
 */
function findPodsResetWhileLoading(
  node: PodNode<unknown>,
  found: Array<PodNode<unknown>>,
): Array<PodNode<unknown>> {
  const visit = (childNode: PodNode<unknown> | undefined): void => {
    if (childNode === undefined) {
      return;
    }
    if (childNode.resetBy === undefined) {
      findPodsResetWhileLoading(childNode, found);
    } else {
      found.push(childNode);
    }
  };
  node.namedChildren?.forEach(visit);
  node.itemNodes?.forEach(visit);
  return found;
}

/**
 * `target` with the place of `node` given what `node` has in `source`: the two are
 * values of the root `node` belongs to. The place is found by the keys that lead to
 * the node, so a row is the row at its position, whatever else the two lists hold.
 * Where `source` has no such place (a parent that is `null`, missing or a string),
 * the node has nothing there, and its key is taken away from `target`.
 *
 * `isKept` is for a pod that a reset left out, which takes what was stored for it
 * (`source`) into the reset value (`target`): the objects on the way to it are made
 * where the reset value has none, and where nothing was stored on the way to it, it
 * keeps what it holds. A pod that was reset keeps what it holds (`source`) inside
 * what was stored (`target`), where that has a place for it: a parent stored as
 * nothing stays nothing.
 */
function withValueFrom(
  target: unknown,
  source: unknown,
  node: PodNode<unknown>,
  isKept: boolean,
): unknown {
  // Once `enableMapsAndSets()` was called, a walk that also steps into the entries of a
  // `Map`, by key, does this (`collections/collectionPersist.ts`, which mirrors this one)
  const walkThroughEntries = collectionHooks.withEntriesFrom;
  if (walkThroughEntries) {
    return walkThroughEntries(target, source, node as never, isKept);
  }
  const path: Array<string | number> = [];
  let ancestor = node;
  while (ancestor.parent !== undefined) {
    path.unshift(ancestor.keyInParent);
    ancestor = ancestor.parent;
  }
  let targetValue = target;
  let sourceValue = source;
  // What the node has in `source`, or `NO_KEY` where `source` has no such key
  let value = source;
  for (const key of path) {
    const isInSource = hasOwnKey(sourceValue, key);
    if (
      // A list gains no row this way, and loses none: a row is only touched where both have it
      ((Array.isArray(targetValue) || Array.isArray(sourceValue)) &&
        !(isInSource && hasOwnKey(targetValue, key))) ||
      !isTraversable(isKept ? sourceValue : targetValue)
    ) {
      return target;
    }
    value = isInSource ? (sourceValue as Record<string, unknown>)[key] : NO_KEY;
    targetValue = readChildValue(targetValue, key);
    sourceValue = readChildValue(sourceValue, key);
  }
  return withValueAt(target, path, 0, value);
}

/**
 * Loads the stored value into the pod (if any), reports completion through
 * `onHydrated`, and from then on writes every change back to storage.
 */
function attachPersistence(
  node: PodNode<unknown>,
  keyOrSettings: string | PersistSettings,
  onHydrated: () => void,
): void {
  let key = '';
  let storage: StorageAdapter | undefined;
  // What the read gave: `NO_KEY` until it has given anything, and so for a read that failed
  let storedValue: unknown = NO_KEY;
  try {
    // Everything that touches what the app handed over happens in here. `localStorage`
    // is missing in SSR and React Native, merely touching it throws in a sandboxed
    // iframe, and `storage` may be a getter that does the same; a read that throws, or
    // gives a promise that cannot be waited for, means "nothing stored".
    const option = typeof keyOrSettings === 'string' ? { key: keyOrSettings } : keyOrSettings;
    key = option.key;
    storage = option.storage ?? (globalThis as { localStorage?: StorageAdapter }).localStorage;
    if (storage && node.podOptions?.restorable !== false) {
      // Known to `restorePods()` from the moment it starts to load, although it has not
      // changed yet: a logout made before the stored session has loaded must reach it,
      // also one that `getItem` itself sets off before it returns
      trackModifiedPod(node);
    }
    storedValue = storage?.getItem(key);
  } catch {
    // Fall through with whatever was resolved before the failure
  }
  const resolvedStorage = storage;

  if (resolvedStorage === undefined) {
    onHydrated();
    return;
  }

  /**
   * 0: no write is under way. 1: one is, from the moment `setItem` is called until it
   * has ended. 2: one is, and the pod changed meanwhile: one more is made when it ends.
   */
  let writeState = 0;
  /**
   * The value storage was last given, or holds as the pod finishes loading; `NO_KEY`
   * where that is not known (a write or a read that failed).
   */
  let writtenValue: unknown;

  /**
   * Stores what the pod holds now, unless storage was given that already. One write
   * is made at a time: two under way at once may land in either order, and the older
   * value could be the one that stays. A change made while one is under way, also by
   * `setItem` itself (an app that resets an expired account as a save is queued), or
   * by the `toJSON()` of a value being turned into text, is one more write after it,
   * never one inside it. A failed write (quota exceeded, now or later) must not break
   * the app: the pod stays correct, and the next change is written as usual.
   */
  const writeStoredValue = (): void => {
    if (writeState > 0) {
      writeState = 2;
      return;
    }
    // (`Object.is`: a pod that holds `NaN` holds what storage was given)
    if (Object.is(node.peek(), writtenValue)) {
      return;
    }
    writtenValue = node.peek();
    writeState = 1;
    // In a launch: a listener that a change made in here wakes (this one among them)
    // runs when the write has ended, and the engine's loop guard stops a storage that
    // changes the pod at every save
    launchPods(() => {
      // `NO_KEY` while storage was given nothing, which ends the write as failed. (It
      // is ended outside the `try`, so that it can never be ended twice.)
      let writeResult: unknown = NO_KEY;
      try {
        const text = serializeValue(writtenValue);
        // (`undefined` or a symbol at the root has no JSON text, and a value that
        // contains itself has none either: nothing is written, and storage keeps
        // what it holds)
        if (text !== undefined) {
          writeResult = resolvedStorage.setItem(key, text);
        }
      } catch {}
      whenSettled(writeResult, finishWriting);
    });
  };

  /** Ends a write, and makes the one a change made meanwhile is owed. */
  const finishWriting = (hasWritten: boolean): void => {
    const isWriteOwed = writeState > 1;
    writeState = 0;
    if (!hasWritten) {
      // Storage was given nothing: what it holds is not known. It is given what the
      // pod holds at the next change, also one back to the value that failed. (Not
      // straight away: a storage that always fails is not written to in a loop.)
      writtenValue = NO_KEY;
    }
    if (isWriteOwed) {
      try {
        writeStoredValue();
      } catch (error) {
        // A listener that a change made by `setItem` woke threw: nobody called this write
        reportUncaughtError(error);
      }
    }
  };

  // (`loadedValue` is `NO_KEY` for a read that failed)
  const finishHydration = (_isRead: boolean, loadedValue?: unknown): void => {
    const resetBy = node.resetBy;
    const currentValue = node.peek();
    // What the pod is to hold for what was stored, or `undefined` for nothing or corrupt
    // JSON, which is ignored: the pod keeps its initial value. A stored object is laid
    // over the object the pod holds, field by field at the top: a field the app has
    // gained since the value was stored (a new setting, in a later release) keeps the
    // value the pod was created with, instead of going missing for everyone who has
    // been here before.
    let storedValue: unknown;
    try {
      // (Nothing stored is `null`, and a read that failed gave `NO_KEY`)
      if (typeof loadedValue === 'string') {
        storedValue = deserializeValue(loadedValue);
        if (hasFields(storedValue) && hasFields(currentValue)) {
          storedValue = { ...currentValue, ...storedValue };
        }
      }
    } catch {
      // Not JSON
    }
    const resetNodes = findPodsResetWhileLoading(node, []);
    let value = storedValue;
    if (resetBy !== undefined) {
      // Reset while it was loading: what was stored is from before the reset (a
      // session, at a logout) and is not loaded. Only a pod the reset left out
      // (after `restorePods({ except })`) takes what was stored for it, where there
      // is such a thing.
      value = currentValue;
      const keptNodes = Array.isArray(resetBy) ? (resetBy[1] as Array<PodNode<unknown>>) : [];
      for (const keptNode of storedValue === undefined ? [] : keptNodes) {
        value = withValueFrom(value, storedValue, keptNode, true);
      }
    }
    if (value !== undefined) {
      // A pod below this one that was reset while it loaded keeps what it holds.
      // Laid into the value, and not written after it: one write, which a listener
      // hears once, and which cannot miss a row that the stored list moves.
      for (const resetNode of resetNodes) {
        value = withValueFrom(value, currentValue, resetNode, false);
      }
      try {
        // (By position: a pod that is held for a row is the pod of the stored row there)
        hydrateByPosition(node, value);
      } catch (error) {
        // A listener of the pod threw. The pod is loaded all the same.
        reportUncaughtError(error);
      }
    }
    // What storage holds now: what was loaded, or, for a pod that this one or one below
    // it was reset in while it loaded, something that is not what the pod holds: what
    // was stored is from before the reset (a session, at a logout), also when the read
    // failed and the pod could not tell what it was
    writtenValue = storedValue === undefined ? currentValue : storedValue;
    if (resetBy !== undefined || resetNodes.length > 0) {
      writtenValue = NO_KEY;
    }
    // The read failed, or gave what is not JSON, and nothing was reset meanwhile (a
    // reset is written now): what storage holds is not known. It is left for the next
    // read (a migration that failed may be tried again), and given what the pod holds
    // at the first change or reset.
    const isStoredValueUnknown =
      writtenValue !== NO_KEY && loadedValue != null && storedValue === undefined;
    try {
      // One launch: a change made inside the `setItem` of the first write wakes the
      // listener that stores, which is there by then and runs when the launch closes.
      launchPods(() => {
        // Listening before the pod says it is loaded, so that a write made by whoever
        // waited for that is stored. (And only now, so that the value just loaded is
        // not written straight back: the listener starts from it.)
        node.onChange(writeStoredValue);
        // What a reset made while the pod loaded kept, and what a listener (or
        // `reportError`) wrote as the value came in, such as a sign-out, are stored
        // here, also when a listener threw
        writeStoredValue();
        if (isStoredValueUnknown) {
          writtenValue = NO_KEY;
        }
        // A reset may leave the value as it was, and is stored all the same: as a
        // reaction to it, when the launch it was made in closes, like a change. So a
        // launch that resets and then imports writes the import alone, and nothing is
        // stored while `restorePods()` is still at work on the pod.
        const storeAfterReset: QueuedSubscriber = { run: writeStoredValue };
        storesAfterReset.set(node, () => launchPods(() => queueSubscriber(storeAfterReset)));
        onHydrated();
      });
    } catch (error) {
      reportUncaughtError(error);
    }
  };

  // Async storage such as React Native AsyncStorage: a rejected read means "nothing stored"
  whenSettled(storedValue, finishHydration);
}
