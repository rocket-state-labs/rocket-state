import { isObject, withoutAbsentFields } from './actorTree';

/** What the agent is shown of an XState Store store, by default. */
export interface XStateStoreState {
  readonly status?: unknown;
  readonly context?: unknown;
  readonly output?: unknown;
  readonly error?: unknown;
  /** For a store the `persist` extension made: whether it has been hydrated yet. */
  readonly hydrated?: unknown;
}

/**
 * A store's snapshot as plain data, every field of its own that a string names: what an
 * app's `select` is given. (The `persist` extension keeps its internals under symbols,
 * which are left out)
 */
export function copyStoreSnapshot(snapshot: unknown): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  // (A store's snapshot is always an object; one that is not throws, and is not reported)
  for (const field of Object.keys(snapshot as object)) {
    fields[field] = (snapshot as Record<string, unknown>)[field];
  }
  return fields;
}

/**
 * What is shown of a store's snapshot by default: `status` and `context`, `output` and
 * `error` when it has them, and `hydrated` for a store the `persist` extension made (its
 * `_persist.hydrated`). What the extensions add beside them (`past` and `future`, or
 * `events` and `undoStack`, of `undoRedo`; the event lists of `persist`) is left out:
 * whole histories that grow with every change.
 */
export function describeStoreSnapshot(snapshot: unknown): XStateStoreState {
  const fields = copyStoreSnapshot(snapshot);
  const persistState = fields['_persist'];
  return withoutAbsentFields({
    status: fields['status'],
    context: fields['context'],
    output: fields['output'],
    error: fields['error'],
    hydrated: isObject(persistState) ? persistState['hydrated'] : undefined,
  });
}
