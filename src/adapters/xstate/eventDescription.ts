import { isObject } from './actorTree';
import type { XStateEvent } from './xstateTypes';

/** The type XState Store's `persist` extension sends a hydration with. */
const REHYDRATE_EVENT_TYPE = '__persist.rehydrate';

/** What a report says of the event that caused it. */
export interface EventDescription {
  action: unknown;
  origin: string | undefined;
}

export function isEvent(value: unknown): value is XStateEvent {
  return isObject(value) && typeof value['type'] === 'string';
}

/** The id of an actor, as an origin names it. */
function readActorId(actorRef: unknown): string | undefined {
  const actorId = isObject(actorRef) ? actorRef['id'] : undefined;
  return typeof actorId === 'string' ? actorId : undefined;
}

/**
 * The action and origin of a report: the event as XState gave it, and the id of the actor
 * that sent it (none for an event the app sent from outside). Two events are shown with
 * less: `xstate.snapshot.<id>` (a child's `syncSnapshot`) without the live snapshot it
 * carries, and a hydration of XState Store's `persist` extension as its type alone, with
 * the origin `persist`, since it carries the raw stored text. An event that reached an
 * actor that no longer runs has `notProcessed` added: `'<id> is stopped'` (or `done`,
 * `error`).
 */
export function describeEvent(
  event: XStateEvent,
  sender: unknown,
  notProcessedBy: string | undefined,
): EventDescription {
  if (event.type === REHYDRATE_EVENT_TYPE) {
    return { action: { type: event.type }, origin: 'persist' };
  }
  let action: Record<string, unknown> = event;
  if (event.type.startsWith('xstate.snapshot.') && 'snapshot' in event) {
    const { snapshot: _liveSnapshot, ...eventWithoutSnapshot } = event;
    action = eventWithoutSnapshot;
  }
  if (notProcessedBy !== undefined) {
    action = { ...action, notProcessed: notProcessedBy };
  }
  return { action, origin: readActorId(sender) };
}
