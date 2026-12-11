import type { XStateActorState } from './xstateTypes';

/**
 * What an agent is shown of an actor and of its children: plain data, built from their
 * snapshots. Never the machine, the state nodes, the history, a function of the snapshot
 * or a live actor: only the fields below. (An actor kept in `context` reaches the wire as
 * XState writes it, `{ xstate$$type: 1, id }`: the session writes a value as JSON at
 * once, and JSON asks an actor for its own `toJSON()`)
 */

/** Children deeper than this (the root is level 0) are counted, not shown. */
const DEEPEST_LEVEL = 5;
/** Children of one actor past this many are counted, not shown. */
const MOST_CHILDREN = 50;

/** The snapshot to show for an actor: the last one seen, or one read from it. */
export type ReadSnapshot = (actorRef: object) => unknown;

type Fields = Record<string, unknown>;

export function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null;
}

/** The fields that hold something: one that is `undefined` is left out, not shown empty. */
export function withoutAbsentFields(fields: Fields): Fields {
  const present: Fields = {};
  for (const field of Object.keys(fields)) {
    if (fields[field] !== undefined) {
      present[field] = fields[field];
    }
  }
  return present;
}

/**
 * The event types the active state nodes have transitions for, guards not asked: an
 * event shown with no change, of a type in this list, was refused by a guard; of a type
 * not in it, no active state handles it. Read from the snapshot's internal list of
 * active state nodes (`_nodes` in XState 5, `nodes` in 6), each with its `transitions`
 * map, and only when every node has that shape: `undefined` otherwise. (Asking
 * `snapshot.can()` would run the app's guards)
 */
function readHandledEvents(snapshot: Fields): string[] | undefined {
  const activeNodes = snapshot['_nodes'] ?? snapshot['nodes'];
  if (!Array.isArray(activeNodes)) {
    return undefined;
  }
  const eventTypes = new Set<string>();
  for (const stateNode of activeNodes) {
    const transitions: unknown = isObject(stateNode) ? stateNode['transitions'] : undefined;
    if (!(transitions instanceof Map)) {
      return undefined;
    }
    transitions.forEach((_, eventType) => eventTypes.add(String(eventType)));
  }
  return Array.from(eventTypes);
}

/** The tags of a snapshot (a `Set`) as a list, or `undefined` when it has none. */
function readTags(snapshot: Fields): string[] | undefined {
  const tags = snapshot['tags'];
  const tagList =
    isObject(tags) && Symbol.iterator in tags ? Array.from(tags as Iterable<string>) : [];
  return tagList.length > 0 ? tagList : undefined;
}

/** The children of an actor that are shown, by their ids, and how many are not. */
function describeChildren(children: unknown, readSnapshot: ReadSnapshot, level: number): Fields {
  const childIds = isObject(children) ? Object.keys(children) : [];
  const shownIds = level < DEEPEST_LEVEL ? childIds.slice(0, MOST_CHILDREN) : [];
  const shownChildren: Record<string, XStateActorState> = {};
  for (const childId of shownIds) {
    const childRef = (children as Fields)[childId];
    // (A child's place may hold nothing: XState types it so)
    shownChildren[childId] = isObject(childRef)
      ? describeActor(childRef, readSnapshot, level + 1)
      : {};
  }
  return {
    children: shownIds.length > 0 ? shownChildren : undefined,
    childrenNotShown:
      childIds.length > shownIds.length ? childIds.length - shownIds.length : undefined,
  };
}

/** An actor and its children, down to `DEEPEST_LEVEL`: each field only where it has one. */
export function describeActor(
  actorRef: object,
  readSnapshot: ReadSnapshot,
  level: number,
): XStateActorState {
  const snapshot = readSnapshot(actorRef);
  if (!isObject(snapshot)) {
    return {};
  }
  const source = (actorRef as Fields)['src'];
  const fields: Fields = {
    value: snapshot['value'],
    status: snapshot['status'],
    tags: readTags(snapshot),
    handles: readHandledEvents(snapshot),
    context: snapshot['context'],
    output: snapshot['output'],
    error: snapshot['error'],
    input: snapshot['input'],
    // (The root's source is its machine, which is not shown)
    src: typeof source === 'string' ? source : undefined,
    ...describeChildren(snapshot['children'], readSnapshot, level),
  };
  return withoutAbsentFields(fields) as XStateActorState;
}
